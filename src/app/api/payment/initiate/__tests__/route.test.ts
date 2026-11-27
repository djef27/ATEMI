/** @jest-environment node */

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/payment/initiate/route';
import { createAdminSupabaseClient } from '@/lib/supabase/server';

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
  RATE_LIMIT_CONFIGS: { paymentInitiate: {} },
}));

jest.mock('@/lib/api-rate-limit', () => ({
  rateLimitResponse: jest.fn(() => null),
}));

jest.mock('@/lib/request', () => ({
  getClientIp: jest.fn(() => '203.0.113.8'),
}));

const originalPaymentProvider = process.env.PAYMENT_PROVIDER;

function createRequest(body: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/payment/initiate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/payment/initiate public provider guard', () => {
  afterEach(() => {
    if (originalPaymentProvider === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = originalPaymentProvider;
    jest.clearAllMocks();
  });

  it.each([
    ['kkiapay', 'BJ'],
    ['fedapay', undefined],
  ])('rejects unsupported checkout configuration (%s, country=%s)', async (provider, country) => {
    process.env.PAYMENT_PROVIDER = provider;
    const response = await POST(createRequest({
      order_number: 'ATM-20261120-123456-ABCDEF',
      tracking_token: '550e8400-e29b-41d4-a716-446655440004',
      ...(country ? { country } : {}),
    }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      success: false,
      error: 'Pays non pris en charge pour le paiement',
    });
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });
});
