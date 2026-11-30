/** @jest-environment node */

import { NextRequest } from 'next/server';

const state = {
  orderStatus: 'pending_payment',
  paymentStatus: 'pending',
  paymentProvider: 'fedapay',
  paymentType: 'full_payment',
};
const rpcMock = jest.fn(async () => ({ data: {}, error: null }));
const createFedaPayTransactionMock = jest.fn();
const getPaymentStatusMock = jest.fn();
const storeIdempotencyResponseMock = jest.fn();
const checkIdempotencyKeyMock = jest.fn(async () => ({ isNew: true }));

jest.mock('@/lib/supabase/server', () => {
  const rowFor = (table: string) => table === 'payments'
    ? {
        id: '00000000-0000-0000-0000-000000000001',
        order_id: '00000000-0000-0000-0000-000000000002',
        amount: 5000,
        currency: 'XOF',
        status: state.paymentStatus,
        payment_type: state.paymentType,
        provider: state.paymentProvider,
        transaction_reference: null,
        provider_transaction_id: null,
        payment_url: null,
      }
    : {
        id: '00000000-0000-0000-0000-000000000002',
        order_number: 'ATM-TEST',
        customer_name: 'Test Client',
        customer_phone: '+229900000000',
        customer_email: null,
        status: state.orderStatus,
      };

  return {
    createAdminSupabaseClient: jest.fn(() => ({
      rpc: rpcMock,
      from: jest.fn((table: string) => {
        const builder: Record<string, unknown> = {};
        const chainable = () => builder;
        builder.select = chainable;
        builder.eq = chainable;
        builder.is = chainable;
        builder.or = chainable;
        builder.update = chainable;
        builder.single = jest.fn(async () => ({ data: rowFor(table), error: null }));
        builder.maybeSingle = jest.fn(async () => ({ data: rowFor(table), error: null }));
        builder.then = (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ data: null, error: null }).then(resolve);
        return builder;
      }),
    })),
  };
});

jest.mock('@/lib/payment/config', () => ({
  getPaymentConfig: jest.fn(() => ({ provider: 'fedapay', isMock: false, apiSecret: 'sk_test_ci_fixture' })),
  validateServiceRoleKey: jest.fn(),
  isLivePaymentEnvironment: jest.fn(() => false),
}));
jest.mock('@/lib/payment/providers', () => ({
  getPaymentProvider: jest.fn(() => ({ getPaymentStatus: getPaymentStatusMock })),
}));
jest.mock('@/lib/payment/providers/fedapay-api', () => ({
  createFedaPayTransaction: createFedaPayTransactionMock,
  createFedaPayPaymentUrl: jest.fn(async () => 'https://checkout.example/token'),
  getFedaPayBaseUrl: jest.fn(() => 'https://sandbox-api.example'),
  getFedaPayTransaction: jest.fn(),
  normalizeFedaPayPhone: jest.fn(() => '90000000'),
}));
jest.mock('@/lib/payment/dispatch', () => ({ dispatchPaymentActions: jest.fn(() => Promise.resolve()) }));
jest.mock('@/lib/idempotency', () => ({
  checkIdempotencyKey: checkIdempotencyKeyMock,
  storeIdempotencyResponse: storeIdempotencyResponseMock,
  releaseIdempotencyKey: jest.fn(async () => {}),
  generateRequestHash: jest.fn(() => 'hash'),
  getIdempotencyKey: jest.fn(() => 'pay:test'),
}));
jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0, reason: 'ok' })),
  RATE_LIMIT_CONFIGS: { paymentInitiate: {}, paymentConfirm: {} },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/request', () => ({ getClientIp: jest.fn(() => '203.0.113.8') }));

function makeRequest(path: string, body: Record<string, unknown>): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const guestBody = {
  order_number: 'ATM-TEST',
  tracking_token: '550e8400-e29b-41d4-a716-446655440004',
  country: 'BJ',
};

describe('PAY-002 — strict payment initiation/confirmation state guards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    state.orderStatus = 'pending_payment';
    state.paymentStatus = 'pending';
    state.paymentProvider = 'fedapay';
    state.paymentType = 'full_payment';
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example';
    createFedaPayTransactionMock.mockResolvedValue({ id: '123', reference: 'FDP-1' });
    getPaymentStatusMock.mockResolvedValue({
      status: 'succeeded', amount: 5000, currency: 'XOF', providerTransactionId: 'KK1', paidAt: null,
    });
    checkIdempotencyKeyMock.mockResolvedValue({ isNew: true });
  });

  describe('initiate', () => {
    it('refuses a non-pending order before contacting the provider', async () => {
      state.orderStatus = 'confirmed';
      const { POST } = await import('@/app/api/payment/initiate/route');
      const response = await POST(makeRequest('/api/payment/initiate', guestBody));
      expect(response.status).toBe(409);
      expect(createFedaPayTransactionMock).not.toHaveBeenCalled();
    });

    it('refuses an already paid payment instead of replaying initiation', async () => {
      state.paymentStatus = 'paid';
      const { POST } = await import('@/app/api/payment/initiate/route');
      const response = await POST(makeRequest('/api/payment/initiate', guestBody));
      expect(response.status).toBe(409);
      expect(createFedaPayTransactionMock).not.toHaveBeenCalled();
    });

    it('refuses a payment status outside pending/failed', async () => {
      state.paymentStatus = 'refunded';
      const { POST } = await import('@/app/api/payment/initiate/route');
      const response = await POST(makeRequest('/api/payment/initiate', guestBody));
      expect(response.status).toBe(409);
      expect(createFedaPayTransactionMock).not.toHaveBeenCalled();
    });
  });

  describe('kkiapay verify', () => {
    beforeEach(() => {
      const { getPaymentConfig } = jest.requireMock('@/lib/payment/config');
      getPaymentConfig.mockReturnValue({
        provider: 'kkiapay', isMock: false, apiKey: 'pk_ci', privateKey: 'private_ci', secretKey: 'secret_ci', sandbox: true,
      });
      state.paymentProvider = 'kkiapay';
    });

    it('refuses a non-pending order before asking the provider', async () => {
      state.orderStatus = 'confirmed';
      const { POST } = await import('@/app/api/payment/kkiapay/verify/route');
      const response = await POST(makeRequest('/api/payment/kkiapay/verify', {
        ...guestBody, transaction_id: 'KK1',
      }));
      expect(response.status).toBe(409);
      expect(getPaymentStatusMock).not.toHaveBeenCalled();
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it('refuses a payment status outside pending/failed', async () => {
      state.paymentStatus = 'paid';
      const { POST } = await import('@/app/api/payment/kkiapay/verify/route');
      const response = await POST(makeRequest('/api/payment/kkiapay/verify', {
        ...guestBody, transaction_id: 'KK1',
      }));
      expect(response.status).toBe(409);
      expect(getPaymentStatusMock).not.toHaveBeenCalled();
      expect(rpcMock).not.toHaveBeenCalled();
    });
  });

  describe('mock confirm', () => {
    beforeEach(() => {
      const config = jest.requireMock('@/lib/payment/config');
      config.getPaymentConfig.mockReturnValue({ provider: 'mock', isMock: true });
      state.paymentProvider = 'mock';
    });

    it('refuses an already processed mock payment', async () => {
      state.paymentStatus = 'paid';
      const { POST } = await import('@/app/api/payment/mock/confirm/route');
      const response = await POST(makeRequest('/api/payment/mock/confirm', guestBody));
      expect(response.status).toBe(409);
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it('refuses a non-pending/failed payment status', async () => {
      state.paymentStatus = 'refunded';
      const { POST } = await import('@/app/api/payment/mock/confirm/route');
      const response = await POST(makeRequest('/api/payment/mock/confirm', guestBody));
      expect(response.status).toBe(409);
      expect(rpcMock).not.toHaveBeenCalled();
    });
  });
});
