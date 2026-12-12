/** @jest-environment node */
// Phase 2: SasPay webhook route — invalid signature, replay, success (mocks).

import { NextRequest } from 'next/server';

const mockVerifyWebhook = jest.fn();
const mockReconcile = jest.fn();
const mockCheckIdempotency = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(() => ({})),
}));

jest.mock('@/lib/payment/config', () => ({
  getPaymentConfig: jest.fn(() => ({
    provider: 'saspay',
    isMock: false,
    apiSecret: 'sk_test',
    webhookSecret: 'whsec_test',
  })),
  validateServiceRoleKey: jest.fn(),
}));

jest.mock('@/lib/payment/providers/saspay', () => ({
  SasPayPaymentProvider: class MockProvider {
    verifyWebhook(...args: unknown[]) { return mockVerifyWebhook(...args); }
  },
  extractSasPayWebhookEvent: jest.fn((body: string, eventHeader: string, timestamp: string) => ({
    id: 'evt-1',
    type: eventHeader,
    timestamp,
    data: { id: 'tx-1' },
  })),
}));

jest.mock('@/lib/payment/saspay-reconciliation', () => ({
  reconcileSasPayWebhook: (...args: unknown[]) => mockReconcile(...args),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0 })),
  RATE_LIMIT_CONFIGS: { paymentWebhook: {} },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/request', () => ({ getClientIp: jest.fn(() => '203.0.113.8') }));
jest.mock('@/lib/idempotency', () => ({
  checkIdempotencyKey: (...args: unknown[]) => mockCheckIdempotency(...args),
  generateRequestHash: jest.fn(() => 'hash'),
  releaseIdempotencyKey: jest.fn(async () => {}),
  storeIdempotencyResponse: jest.fn(async () => {}),
}));

function webhookRequest(event = 'transaction.success') {
  return new NextRequest('http://localhost/api/payment/saspay/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-webhook-signature': 'sig',
      'x-webhook-timestamp': '1700000000',
      'x-webhook-event': event,
    },
    body: JSON.stringify({ event, data: { id: 'tx-1' } }),
  });
}

describe('POST /api/payment/saspay/webhook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockVerifyWebhook.mockResolvedValue({ valid: true });
    mockCheckIdempotency.mockResolvedValue({ isNew: true });
    mockReconcile.mockResolvedValue({ status: 'paid', alreadyProcessed: false, orderNumber: 'ATM-1' });
  });

  it('rejects an invalid signature with 401 before any reconciliation', async () => {
    mockVerifyWebhook.mockResolvedValue({ valid: false, error: 'Signature invalide' });
    const { POST } = await import('../route');
    const response = await POST(webhookRequest());
    expect(response.status).toBe(401);
    expect(mockReconcile).not.toHaveBeenCalled();
    expect(mockCheckIdempotency).not.toHaveBeenCalled();
  });

  it('returns the stored response on webhook replay without reconciling again', async () => {
    mockCheckIdempotency.mockResolvedValue({
      isNew: false,
      existingResponse: { success: true, processed: true, status: 'paid' },
    });
    const { POST } = await import('../route');
    const response = await POST(webhookRequest());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, processed: true, status: 'paid' });
    expect(mockReconcile).not.toHaveBeenCalled();
  });

  it('reconciles a valid signed success event exactly once', async () => {
    const { POST } = await import('../route');
    const response = await POST(webhookRequest());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, processed: true, status: 'paid' });
    expect(mockReconcile).toHaveBeenCalledWith(expect.anything(), 'tx-1');
    expect(mockCheckIdempotency).toHaveBeenCalledWith(
      'pay:saspay:event:evt-1',
      expect.anything(),
      'hash'
    );
  });

  it('acknowledges unknown event types without reconciliation', async () => {
    const { POST } = await import('../route');
    const response = await POST(webhookRequest('transaction.refunded'));
    expect(response.status).toBe(200);
    expect(mockReconcile).not.toHaveBeenCalled();
  });
});
