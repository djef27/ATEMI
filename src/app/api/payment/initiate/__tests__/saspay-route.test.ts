/** @jest-environment node */

import { NextRequest } from 'next/server';

const mockCreateCheckoutSession = jest.fn();
const insertCalls: Array<[string, unknown]> = [];
const updateCalls: Array<[string, unknown]> = [];
const events: string[] = [];

let existingSession: Record<string, unknown> | null = null;

const orderRow = {
  id: 'order-1',
  order_number: 'ATM-TEST',
  customer_name: 'Test Client',
  customer_phone: '+229900000000',
  customer_email: 'customer@example.com',
  status: 'pending_payment',
};

const paymentRow = {
  id: 'payment-1',
  order_id: 'order-1',
  amount: 5000,
  currency: 'XOF',
  status: 'pending',
  payment_type: 'full_payment',
  provider: null,
  transaction_reference: null,
  provider_transaction_id: null,
  payment_url: null,
};

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(() => ({
    from: jest.fn((table: string) => {
      const builder: Record<string, unknown> = {};
      builder.select = jest.fn(() => builder);
      builder.eq = jest.fn(() => builder);
      builder.in = jest.fn(() => builder);
      builder.order = jest.fn(() => builder);
      builder.limit = jest.fn(() => builder);
      builder.insert = jest.fn((values: unknown) => {
        insertCalls.push([table, values]);
        if (table === 'saspay_checkout_sessions') events.push('insert-session');
        return builder;
      });
      builder.update = jest.fn((values: unknown) => {
        updateCalls.push([table, values]);
        events.push(table === 'payments' ? 'update-payment' : 'update-session');
        return builder;
      });
      builder.single = jest.fn(async () => {
        if (table === 'orders') return { data: orderRow, error: null };
        if (table === 'payments') return { data: paymentRow, error: null };
        if (table === 'saspay_checkout_sessions') return { data: { id: 'session-row-1' }, error: null };
        return { data: null, error: null };
      });
      builder.maybeSingle = jest.fn(async () => {
        if (table === 'saspay_checkout_sessions') return { data: existingSession, error: null };
        return { data: null, error: null };
      });
      builder.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
        Promise.resolve({ data: null, error: null }).then(resolve, reject);
      return builder;
    }),
    rpc: jest.fn(async () => ({ data: null, error: null })),
  })),
}));

jest.mock('@/lib/payment/config', () => ({
  getPaymentConfig: jest.fn(() => ({
    provider: 'saspay',
    isMock: false,
    apiKey: '',
    apiSecret: 'sk_test_unit_test',
    privateKey: '',
    secretKey: '',
    webhookSecret: 'unit-test-webhook-secret',
    sandbox: true,
    isProduction: false,
    apiBaseUrl: 'https://sandbox-api.saspay.me/api/v1',
  })),
}));

jest.mock('@/lib/payment/providers/saspay', () => ({
  SasPayPaymentProvider: class MockSasPayPaymentProvider {
    createCheckoutSession(...args: unknown[]) {
      events.push('create-checkout');
      return mockCreateCheckoutSession(...args);
    }
  },
}));

jest.mock('@/lib/payment/providers/fedapay-api', () => ({
  createFedaPayPaymentUrl: jest.fn(),
  createFedaPayTransaction: jest.fn(),
  getFedaPayBaseUrl: jest.fn(() => 'https://sandbox-api.fedapay.com'),
  getFedaPayTransaction: jest.fn(),
  normalizeFedaPayPhone: jest.fn((phone: string) => phone),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0, reason: 'ok' })),
  RATE_LIMIT_CONFIGS: { paymentInitiate: {} },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/request', () => ({ getClientIp: jest.fn(() => '203.0.113.8') }));
jest.mock('@/lib/idempotency', () => ({
  checkIdempotencyKey: jest.fn(async () => ({ isNew: true })),
  generateRequestHash: jest.fn(() => 'hash'),
  getIdempotencyKey: jest.fn(() => 'test-idempotency-key'),
  releaseIdempotencyKey: jest.fn(async () => {}),
  storeIdempotencyResponse: jest.fn(async () => {}),
}));

const checkoutSessionId = 'c9a17e2c-4b1a-4f0e-9c3d-2a1b3c4d5e6f';
const checkoutUrl = `https://sandbox-checkout.saspay.me/checkout/${checkoutSessionId}`;

function createRequest(country = 'BJ') {
  return new NextRequest('http://localhost/api/payment/initiate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'Idempotency-Key': 'test-idempotency-key',
    },
    body: JSON.stringify({
      order_number: 'ATM-TEST',
      tracking_token: '550e8400-e29b-41d4-a716-446655440004',
      country,
      payment_method: 'mobile_money',
    }),
  });
}

describe('POST /api/payment/initiate — SasPay hosted checkout', () => {
  const originalProvider = process.env.PAYMENT_PROVIDER;

  beforeEach(() => {
    jest.clearAllMocks();
    insertCalls.length = 0;
    updateCalls.length = 0;
    events.length = 0;
    existingSession = null;
    process.env.PAYMENT_PROVIDER = 'saspay';
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example';
    mockCreateCheckoutSession.mockResolvedValue({
      id: checkoutSessionId,
      checkoutUrl,
      status: 'PENDING',
    });
  });

  afterEach(() => {
    if (originalProvider === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = originalProvider;
  });

  it('reserves a durable session before creating the hosted checkout and returns its URL', async () => {
    const { POST } = await import('@/app/api/payment/initiate/route');

    const response = await POST(createRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      provider: 'saspay',
      payment_url: checkoutUrl,
    });
    expect(insertCalls).toEqual([
      ['saspay_checkout_sessions', {
        payment_id: 'payment-1',
        description: 'ATEMI-payment-1',
        status: 'creating',
      }],
    ]);
    expect(mockCreateCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({
      amount: 5000,
      country: 'BJ',
      customerEmail: 'customer@example.com',
      customerName: 'Test Client',
      customerPhone: '+229900000000',
      description: 'ATEMI-payment-1',
      paymentId: 'payment-1',
      orderId: 'order-1',
      returnUrl: expect.stringContaining('/paiement?order=ATM-TEST'),
    }));
    expect(events.indexOf('insert-session')).toBeLessThan(events.indexOf('create-checkout'));
    expect(events).toContain('update-session');
  });

  it('reuses a pending hosted checkout without creating a second provider session', async () => {
    existingSession = {
      id: 'session-row-1',
      provider_session_id: checkoutSessionId,
      checkout_url: checkoutUrl,
      status: 'pending',
      description: 'ATEMI-payment-1',
    };
    const { POST } = await import('@/app/api/payment/initiate/route');

    const response = await POST(createRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      provider: 'saspay',
      payment_url: checkoutUrl,
    });
    expect(mockCreateCheckoutSession).not.toHaveBeenCalled();
    expect(insertCalls).toEqual([]);
  });

  it('fails safe (502) and marks the session unknown when the provider call fails', async () => {
    mockCreateCheckoutSession.mockRejectedValueOnce(new Error('provider down'));
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const { POST } = await import('@/app/api/payment/initiate/route');
      const response = await POST(createRequest());
      expect(response.status).toBe(502);
      const body = await response.json();
      expect(body.success).toBe(false);
      // The ambiguous session is locked for reconciliation, never silently reused as paid.
      expect(updateCalls).toContainEqual([
        'saspay_checkout_sessions',
        expect.objectContaining({ status: 'unknown' }),
      ]);
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('returns 202 pending_confirmation for an in-flight session without a second provider call', async () => {
    existingSession = {
      id: 'session-row-creating',
      provider_session_id: null,
      checkout_url: null,
      status: 'creating',
      description: 'ATEMI-payment-1',
    };
    const { POST } = await import('@/app/api/payment/initiate/route');
    const response = await POST(createRequest());
    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      provider: 'saspay',
      pending_confirmation: true,
    });
    expect(mockCreateCheckoutSession).not.toHaveBeenCalled();
    expect(insertCalls).toEqual([]);
  });

  it('rejects non-BJ countries before any provider call (adapter is BJ-only)', async () => {
    const { POST } = await import('@/app/api/payment/initiate/route');
    const response = await POST(createRequest('CI'));
    // Rejected by the upstream country validation (400) before the provider call.
    expect(response.status).toBe(400);
    expect(mockCreateCheckoutSession).not.toHaveBeenCalled();
    expect(insertCalls).toEqual([]);
  });

  it('always charges the persisted payment amount, never a client-supplied amount', async () => {
    const { POST } = await import('@/app/api/payment/initiate/route');
    const request = new NextRequest('http://localhost/api/payment/initiate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'Idempotency-Key': 'test-idempotency-key' },
      body: JSON.stringify({
        order_number: 'ATM-TEST',
        tracking_token: '550e8400-e29b-41d4-a716-446655440004',
        country: 'BJ',
        payment_method: 'mobile_money',
        amount: 1,
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(mockCreateCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 5000 })
    );
  });
});
