/** @jest-environment node */

import { NextRequest } from 'next/server';

const storedResponse = {
  success: true,
  payment_url: 'https://checkout.example/stored-token',
  provider: 'fedapay',
};
const storedStatus = 201;
const createFedaPayTransactionMock = jest.fn();
const updateCalls: unknown[][] = [];

jest.mock('@/lib/supabase/server', () => {
  const rowFor = (table: string) => table === 'payments'
    ? {
        id: 'payment-1',
        order_id: 'order-1',
        amount: 5000,
        currency: 'XOF',
        status: 'pending',
        payment_type: 'full_payment',
        provider: 'fedapay',
        transaction_reference: 'FDP-STORED',
        provider_transaction_id: '123',
        payment_url: 'https://checkout.example/stored-token',
      }
    : {
        id: 'order-1',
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
    checkIdempotencyKey: jest.fn(async () => ({
      isNew: false,
      existingResponse: storedResponse,
      existingStatus: storedStatus,
    })),
    storeIdempotencyResponse: jest.fn(async () => {}),
  };
});

describe('API-002 — replay of a stored payment initiation response', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    updateCalls.length = 0;
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example';
    createFedaPayTransactionMock.mockResolvedValue({ id: '999', reference: 'FDP-FRESH' });
  });

  it('returns the stored body and status without calling the provider or overwriting references', async () => {
    const { POST } = await import('@/app/api/payment/initiate/route');
    const request = new NextRequest('http://localhost/api/payment/initiate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        order_number: 'ATM-TEST',
        tracking_token: '550e8400-e29b-41d4-a716-446655440004',
        country: 'BJ',
        payment_method: 'mobile_money',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(storedStatus);
    expect(await response.json()).toEqual(storedResponse);
    expect(createFedaPayTransactionMock).not.toHaveBeenCalled();
    expect(updateCalls).toEqual([]);
  });
});
