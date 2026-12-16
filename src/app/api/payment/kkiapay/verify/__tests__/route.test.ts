/** @jest-environment node */

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/payment/kkiapay/verify/route';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { getKkiaPayPaymentProviderForVerification } from '@/lib/payment/providers';
import { KKiaPayPaymentProvider } from '@/lib/payment/providers/kkiapay';

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({
    allowed: true,
    remaining: 9,
    retryAfterMs: 0,
    reason: 'ok',
  }),
  RATE_LIMIT_CONFIGS: { paymentConfirm: {} },
}));

jest.mock('@/lib/api-rate-limit', () => ({
  rateLimitResponse: jest.fn(() => null),
}));

jest.mock('@/lib/payment/config', () => ({
  validateServiceRoleKey: jest.fn(),
}));

jest.mock('@/lib/payment/providers', () => ({
  getKkiaPayPaymentProviderForVerification: jest.fn(),
}));

jest.mock('@/lib/request', () => ({
  getClientIp: jest.fn(() => '203.0.113.8'),
}));

jest.mock('@/lib/idempotency', () => ({
  checkIdempotencyKey: jest.fn(),
  generateRequestHash: jest.fn(),
  storeIdempotencyResponse: jest.fn(),
}));

jest.mock('@/lib/payment/dispatch', () => ({
  dispatchPaymentActions: jest.fn(),
}));

const orderId = '550e8400-e29b-41d4-a716-446655440003';
const paymentId = '550e8400-e29b-41d4-a716-446655440005';
const orderNumber = 'ATM-20261206-123456-ABCDEF';
const trackingToken = '550e8400-e29b-41d4-a716-446655440004';
const transactionId = 'kkiapay-transaction-123';
const previousProvider = process.env.PAYMENT_PROVIDER;
const mockGetKkiaPayPaymentProvider = jest.mocked(getKkiaPayPaymentProviderForVerification);

function createQuery(result: { data: unknown; error: unknown }) {
  const query = {} as Record<string, jest.Mock>;
  for (const method of ['select', 'eq', 'is', 'update']) {
    query[method] = jest.fn(() => query);
  }
  query.single = jest.fn().mockResolvedValue(result);
  query.maybeSingle = jest.fn().mockResolvedValue(result);
  return query;
}

function createRequest() {
  return new NextRequest('http://localhost/api/payment/kkiapay/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      order_number: orderNumber,
      tracking_token: trackingToken,
      transaction_id: transactionId,
    }),
  });
}

function configureSupabase(paymentProvider: string) {
  const orderQuery = createQuery({
    data: { id: orderId, order_number: orderNumber, status: 'pending_payment' },
    error: null,
  });
  const paymentQuery = createQuery({
    data: {
      id: paymentId,
      order_id: orderId,
      amount: 12500,
      currency: 'XOF',
      status: 'pending',
      payment_type: 'full_payment',
      provider: paymentProvider,
    },
    error: null,
  });
  (createAdminSupabaseClient as jest.Mock).mockReturnValue({
    from: jest.fn((table: string) => (
      table === 'orders' ? orderQuery : paymentQuery
    )),
  });
}

describe('POST /api/payment/kkiapay/verify', () => {
  afterEach(() => {
    if (previousProvider === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = previousProvider;
    jest.clearAllMocks();
  });

  it('verifies a historical KKiaPay payment while SasPay is the active provider', async () => {
    process.env.PAYMENT_PROVIDER = 'saspay';
    configureSupabase('kkiapay');
    const getPaymentStatus = jest.fn().mockResolvedValue({
      providerTransactionId: transactionId,
      amount: 12500,
      currency: 'XOF',
      status: 'pending',
      paidAt: null,
      metadata: {},
    });
    const provider = new KKiaPayPaymentProvider({
      publicKey: 'sandbox-public-key',
      privateKey: 'sandbox-private-key',
      secretKey: 'sandbox-secret-key',
      sandbox: true,
    });
    jest.spyOn(provider, 'getPaymentStatus').mockImplementation(getPaymentStatus);
    mockGetKkiaPayPaymentProvider.mockReturnValue(provider);

    const response = await POST(createRequest());

    expect(response.status).toBe(202);
    expect(getKkiaPayPaymentProviderForVerification).toHaveBeenCalledTimes(1);
    expect(getPaymentStatus).toHaveBeenCalledWith(transactionId);
  });

  it('does not verify a SasPay payment through the legacy KKiaPay route', async () => {
    process.env.PAYMENT_PROVIDER = 'saspay';
    configureSupabase('saspay');

    const response = await POST(createRequest());

    expect(response.status).toBe(409);
    expect(getKkiaPayPaymentProviderForVerification).not.toHaveBeenCalled();
  });
});
