/** @jest-environment node */

import { NextRequest } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

const releaseMock = jest.fn(async () => {});
const storeMock = jest.fn(async () => {});
const checkMock = jest.fn(async () => ({ isNew: true }));
const createFedaPayTransactionMock = jest.fn();
const updateCalls: unknown[][] = [];

jest.mock('@/lib/supabase/server', () => {
  const paymentRow = {
    id: '00000000-0000-0000-0000-000000000001',
    order_id: '00000000-0000-0000-0000-000000000002',
    amount: 5000,
    currency: 'XOF',
    status: 'pending',
    provider: 'fedapay',
    transaction_reference: null,
    provider_transaction_id: null,
    payment_url: null,
  };
  const orderRow = {
    id: '00000000-0000-0000-0000-000000000002',
    order_number: 'ATM-TEST',
    customer_name: 'Test Client',
    customer_phone: '+229900000000',
    customer_email: null,
    status: 'pending_payment',
  };

  return {
    createAdminSupabaseClient: jest.fn(() => ({
      from: jest.fn((table: string) => {
        const builder: Record<string, unknown> = {};
        const chainable = () => builder;
        builder.select = chainable;
        builder.eq = chainable;
        builder.is = chainable;
        builder.or = chainable;
        builder.update = jest.fn((values: unknown) => {
          updateCalls.push([table, values]);
          return builder;
        });
        builder.single = jest.fn(async () => ({
          data: table === 'payments' ? paymentRow : orderRow,
          error: null,
        }));
        builder.maybeSingle = builder.single;
        builder.then = (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ data: null, error: null }).then(resolve);
        return builder;
      }),
    })),
  };
});

jest.mock('@/lib/payment/config', () => ({
  getPaymentConfig: jest.fn(() => ({
    provider: 'fedapay', isMock: false, apiSecret: 'sk_test_ci_fixture', apiKey: 'pk_ci_fixture',
  })),
}));
jest.mock('@/lib/payment/providers/fedapay-api', () => ({
  createFedaPayTransaction: createFedaPayTransactionMock,
  createFedaPayPaymentUrl: jest.fn(async () => 'https://checkout.example/fresh-token'),
  getFedaPayBaseUrl: jest.fn(() => 'https://sandbox-api.example'),
  getFedaPayTransaction: jest.fn(),
  normalizeFedaPayPhone: jest.fn(() => '90000000'),
}));
jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0, reason: 'ok' })),
  RATE_LIMIT_CONFIGS: { paymentInitiate: {} },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/request', () => ({ getClientIp: jest.fn(() => '203.0.113.8') }));
jest.mock('@/lib/idempotency', () => {
  const actual = jest.requireActual('@/lib/idempotency');
  return {
    ...actual,
    checkIdempotencyKey: checkMock,
    getIdempotencyKey: jest.fn(() => 'pay:initiate:test'),
    generateRequestHash: jest.fn(() => 'hash'),
    storeIdempotencyResponse: storeMock,
    releaseIdempotencyKey: releaseMock,
  };
});

function makeRequest() {
  return new NextRequest('http://localhost/api/payment/initiate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      order_number: 'ATM-TEST',
      tracking_token: '550e8400-e29b-41d4-a716-446655440004',
      country: 'BJ',
    }),
  });
}

describe('PAY-014 — idempotency reservation released on transient failure', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    updateCalls.length = 0;
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example';
    checkMock.mockResolvedValue({ isNew: true });
    createFedaPayTransactionMock.mockResolvedValue({ id: '123', reference: 'FDP-1' });
  });

  it('releases the reserved key when the provider call fails, so an identical retry can proceed', async () => {
    const { POST } = await import('@/app/api/payment/initiate/route');

    createFedaPayTransactionMock.mockRejectedValueOnce(new Error('provider indisponible'));
    const failed = await POST(makeRequest());
    expect(failed.status).toBe(502);
    expect(releaseMock).toHaveBeenCalledWith('pay:initiate:test');
    expect(storeMock).not.toHaveBeenCalled();

    const retry = await POST(makeRequest());
    expect(retry.status).toBe(200);
    expect(storeMock).toHaveBeenCalledTimes(1);
  });

  it('does not release a key whose response has already been stored', async () => {
    const { POST } = await import('@/app/api/payment/initiate/route');
    const response = await POST(makeRequest());
    expect(response.status).toBe(200);
    expect(storeMock).toHaveBeenCalledTimes(1);
    expect(releaseMock).not.toHaveBeenCalled();
  });

  it('applies the same release rule to webhook reservations', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/payment/webhook/route.ts'),
      'utf-8'
    );
    expect(source).toContain('releaseIdempotencyKey(state.reservedKey)');
    expect(source).toContain('!state.stored && response.status >= 400');
    expect(source).toContain('if (idempotencyResult.isNew)');
  });
});
