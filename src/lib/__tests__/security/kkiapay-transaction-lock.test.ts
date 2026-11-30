/** @jest-environment node */

import { NextRequest } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

const paymentId = '00000000-0000-0000-0000-000000000001';
const otherPaymentId = '00000000-0000-0000-0000-000000000099';
const transactionId = 'KK-CROSS-ORDER';

const state = {
  // Simulates a concurrent request that already claimed this transaction.
  transactionOwner: null as string | null,
  claimSucceededWithoutLock: false,
};
const chainCalls: Array<[string, ...unknown[]]> = [];
const rpcMock = jest.fn(async () => ({ data: { already_processed: false }, error: null }));
const getPaymentStatusMock = jest.fn(async () => ({
  status: 'succeeded', amount: 5000, currency: 'XOF', providerTransactionId: transactionId, paidAt: null,
}));

jest.mock('@/lib/supabase/server', () => {
  const paymentRow = {
    id: paymentId,
    order_id: '00000000-0000-0000-0000-000000000002',
    amount: 5000,
    currency: 'XOF',
    status: 'pending',
    payment_type: 'full_payment',
    provider: 'kkiapay',
  };
  const orderRow = {
    id: '00000000-0000-0000-0000-000000000002',
    order_number: 'ATM-TEST',
    status: 'pending_payment',
  };

  return {
    createAdminSupabaseClient: jest.fn(() => ({
      rpc: rpcMock,
      from: jest.fn((table: string) => {
        let atomicClaimRequested = false;
        let updateFlow = false;
        const filters: Array<[string, unknown]> = [];
        const builder: Record<string, unknown> = {};
        const chainable = (name: string) => (...args: unknown[]) => {
          chainCalls.push([name, ...args]);
          if (name === 'is' && args[0] === 'provider_transaction_id' && args[1] === null) {
            atomicClaimRequested = true;
          }
          filters.push([name, args[0]] as [string, unknown]);
          return builder;
        };
        builder.select = chainable('select');
        builder.eq = chainable('eq');
        builder.is = chainable('is');
        builder.or = chainable('or');
        builder.maybeSingle = jest.fn(async () => {
          if (updateFlow && atomicClaimRequested) {
            return state.transactionOwner
              ? { data: null, error: null }
              : { data: { id: paymentId }, error: null };
          }
          if (table === 'payments' && filters.some(([, value]) => value === 'provider_transaction_id')) {
            return {
              data: state.transactionOwner ? { id: state.transactionOwner } : null,
              error: null,
            };
          }
          return { data: table === 'payments' ? paymentRow : orderRow, error: null };
        });
        builder.single = builder.maybeSingle;
        builder.then = (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ data: null, error: null }).then(resolve);
        builder.update = (values: unknown) => {
          chainCalls.push(['update', values]);
          updateFlow = true;
          if ((values as { provider_transaction_id?: unknown }).provider_transaction_id) {
            atomicClaimRequested = true;
          }
          if (!atomicClaimRequested && state.transactionOwner) {
            // Without the conditional claim, a stale pre-check lets the write
            // succeed and steal a transaction owned by another payment.
            state.claimSucceededWithoutLock = true;
          }
          return builder;
        };
        return builder;
      }),
    })),
  };
});

jest.mock('@/lib/payment/config', () => ({
  getPaymentConfig: jest.fn(() => ({
    provider: 'kkiapay', isMock: false, apiKey: 'pk_ci', privateKey: 'private_ci', secretKey: 'secret_ci', sandbox: true,
  })),
  validateServiceRoleKey: jest.fn(),
}));
jest.mock('@/lib/payment/providers', () => ({
  getPaymentProvider: jest.fn(() => ({ getPaymentStatus: getPaymentStatusMock })),
}));
jest.mock('@/lib/payment/dispatch', () => ({ dispatchPaymentActions: jest.fn(() => Promise.resolve()) }));
jest.mock('@/lib/idempotency', () => ({
  checkIdempotencyKey: jest.fn(async () => ({ isNew: true })),
  storeIdempotencyResponse: jest.fn(async () => {}),
  generateRequestHash: jest.fn(() => 'hash'),
}));
jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0, reason: 'ok' })),
  RATE_LIMIT_CONFIGS: { paymentConfirm: {} },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/request', () => ({ getClientIp: jest.fn(() => '203.0.113.8') }));

function makeRequest() {
  return new NextRequest('http://localhost/api/payment/kkiapay/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      order_number: 'ATM-TEST',
      tracking_token: '550e8400-e29b-41d4-a716-446655440004',
      transaction_id: transactionId,
    }),
  });
}

describe('PAY-001 — KKiaPay transaction_id to payment_id lock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    chainCalls.length = 0;
    state.transactionOwner = null;
    state.claimSucceededWithoutLock = false;
    getPaymentStatusMock.mockResolvedValue({
      status: 'succeeded', amount: 5000, currency: 'XOF', providerTransactionId: transactionId, paidAt: null,
    });
  });

  it('SDK exposes only verify/refund: no documented order_id lookup', () => {
    const sdk = fs.readFileSync(
      path.join(process.cwd(), 'node_modules/@kkiapay-org/nodejs-sdk/lib/index.ts'),
      'utf-8'
    );
    expect(sdk).toContain('verify:');
    expect(sdk).toContain('refund:');
    expect(sdk).not.toMatch(/order_id|payment_id/);
    const route = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/payment/kkiapay/verify/route.ts'),
      'utf-8'
    );
    expect(route).toContain("provider_transaction_id: transaction_id");
    expect(route).toContain("is('provider_transaction_id', null)");
  });

  it('rejects a cross-order replay even if the pre-check missed the concurrent claim', async () => {
    state.transactionOwner = otherPaymentId;
    const { POST } = await import('@/app/api/payment/kkiapay/verify/route');
    const response = await POST(makeRequest());

    expect(response.status).toBe(409);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(state.claimSucceededWithoutLock).toBe(false);
  });

  it('claims the transaction with an atomic conditional update', async () => {
    const { POST } = await import('@/app/api/payment/kkiapay/verify/route');
    const response = await POST(makeRequest());

    expect(response.status).toBe(200);
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(chainCalls).toContainEqual(['is', 'provider_transaction_id', null]);
    const updateIndex = chainCalls.findIndex(([name]) => name === 'update');
    const claimIndex = chainCalls.findIndex(
      ([name, column, value]) => name === 'is' && column === 'provider_transaction_id' && value === null
    );
    expect(updateIndex).toBeGreaterThan(-1);
    expect(claimIndex).toBeGreaterThan(updateIndex);
  });
});
