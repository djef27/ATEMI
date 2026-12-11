/** @jest-environment node */

import { createHmac } from 'crypto';
import { getPaymentConfig, resetPaymentConfig } from '@/lib/payment/config';
import {
  extractSasPayWebhookEvent,
  SasPayPaymentProvider,
} from '@/lib/payment/providers/saspay';

const originalEnv = {
  PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
  SASPAY_MODE: process.env.SASPAY_MODE,
  SASPAY_API_KEY_SANDBOX: process.env.SASPAY_API_KEY_SANDBOX,
  SASPAY_API_KEY_LIVE: process.env.SASPAY_API_KEY_LIVE,
  SASPAY_WEBHOOK_SECRET: process.env.SASPAY_WEBHOOK_SECRET,
  SASPAY_LIVE_ENABLED: process.env.SASPAY_LIVE_ENABLED,
  VERCEL_ENV: process.env.VERCEL_ENV,
};

const sessionId = 'c9a17e2c-4b1a-4f0e-9c3d-2a1b3c4d5e6f';
const paymentId = '9c3f2a10-4b7e-4f1a-9d2e-9b6a7c1e4a02';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createProvider(sandbox = true) {
  return new SasPayPaymentProvider({
    apiSecret: sandbox ? 'sk_test_unit_test' : 'sk_live_unit_test',
    apiBaseUrl: sandbox
      ? 'https://sandbox-api.saspay.me/api/v1'
      : 'https://api.saspay.me/api/v1',
    webhookSecret: 'unit-test-webhook-secret',
    sandbox,
  });
}

afterEach(() => {
  jest.restoreAllMocks();
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  resetPaymentConfig();
});

describe('SasPay configuration', () => {
  function configureSandbox() {
    process.env.PAYMENT_PROVIDER = 'saspay';
    process.env.SASPAY_MODE = 'sandbox';
    process.env.SASPAY_API_KEY_SANDBOX = 'sk_test_unit_test';
    process.env.SASPAY_WEBHOOK_SECRET = 'unit-test-webhook-secret';
    process.env.VERCEL_ENV = 'preview';
    delete process.env.SASPAY_API_KEY_LIVE;
    delete process.env.SASPAY_LIVE_ENABLED;
    resetPaymentConfig();
  }

  it('uses the fixed Sandbox API and matching secret key', () => {
    configureSandbox();

    expect(getPaymentConfig()).toMatchObject({
      provider: 'saspay',
      apiSecret: 'sk_test_unit_test',
      apiBaseUrl: 'https://sandbox-api.saspay.me/api/v1',
      webhookSecret: 'unit-test-webhook-secret',
      sandbox: true,
    });
  });

  it('defaults the SasPay mode to Sandbox when no mode is supplied', () => {
    configureSandbox();
    delete process.env.SASPAY_MODE;
    resetPaymentConfig();

    expect(getPaymentConfig()).toMatchObject({
      apiBaseUrl: 'https://sandbox-api.saspay.me/api/v1',
      sandbox: true,
    });
  });

  it('fails closed when the Sandbox key is missing or has the wrong mode prefix', () => {
    configureSandbox();
    delete process.env.SASPAY_API_KEY_SANDBOX;
    resetPaymentConfig();
    expect(() => getPaymentConfig()).toThrow('SASPAY_API_KEY_SANDBOX');

    process.env.SASPAY_API_KEY_SANDBOX = 'sk_live_wrong_mode';
    resetPaymentConfig();
    expect(() => getPaymentConfig()).toThrow('doit commencer par sk_test_');
  });

  it('rejects Live mode outside an explicitly enabled Vercel Production deployment', () => {
    configureSandbox();
    process.env.SASPAY_MODE = 'live';
    process.env.SASPAY_API_KEY_LIVE = 'sk_live_unit_test';
    process.env.SASPAY_LIVE_ENABLED = 'true';
    resetPaymentConfig();

    expect(() => getPaymentConfig()).toThrow('SasPay Live est désactivé');
  });

  it('never allows Sandbox credentials on Vercel Production', () => {
    configureSandbox();
    process.env.VERCEL_ENV = 'production';
    resetPaymentConfig();

    expect(() => getPaymentConfig()).toThrow('Sandbox est interdit');
  });
});

describe('SasPay hosted checkout and transaction verification', () => {
  it('creates a Benin XOF checkout using the documented hosted endpoint', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(jsonResponse({
      success: true,
      data: {
        id: sessionId,
        status: 'PENDING',
        checkout_url: `https://sandbox-checkout.saspay.me/checkout/${sessionId}`,
      },
      code: 201,
    }, 201));

    const checkout = await createProvider().createCheckoutSession({
      amount: 12500,
      country: 'BJ',
      customerEmail: 'customer@example.com',
      customerName: 'Test Customer',
      customerPhone: '+22990000000',
      description: 'ATEMI test order',
      returnUrl: 'https://atemi.example/paiement?return=1',
      paymentId,
      orderId: sessionId,
    });

    expect(checkout).toEqual({
      id: sessionId,
      checkoutUrl: `https://sandbox-checkout.saspay.me/checkout/${sessionId}`,
      status: 'PENDING',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://sandbox-api.saspay.me/api/v1/checkout-sessions/',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer sk_test_unit_test' }),
      })
    );
    const request = fetchMock.mock.calls[0][1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      amount: '12500.00',
      currency: 'XOF',
      country: 'BJ',
      customer_email: 'customer@example.com',
      metadata: { payment_id: paymentId, order_id: sessionId },
    });
  });

  it('rejects a checkout URL on the wrong environment host', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(jsonResponse({
      success: true,
      data: {
        id: sessionId,
        status: 'PENDING',
        checkout_url: `https://pay.saspay.me/checkout/${sessionId}`,
      },
    }, 201));

    await expect(createProvider().createCheckoutSession({
      amount: 12500,
      country: 'BJ',
      customerEmail: 'customer@example.com',
      customerName: 'Test Customer',
      customerPhone: '+22990000000',
      description: 'ATEMI test order',
      returnUrl: 'https://atemi.example/paiement?return=1',
      paymentId,
      orderId: sessionId,
    })).rejects.toThrow('untrusted checkout URL');
  });

  it('accepts a verified XOF success and rejects an amount with fractional units', async () => {
    const payload = {
      success: true,
      data: {
        id: paymentId,
        reference: 'TXN-TEST-001',
        merchant: 'merchant-test',
        transaction_type: 'PAIEMENT',
        flow_direction: 'INBOUND',
        description: 'ATEMI test order',
        requested_amount: '12500.00',
        currency: 'XOF',
        status: 'SUCCESS',
        updated_at: '2026-12-06T10:00:00Z',
      },
    };
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(jsonResponse(payload));

    await expect(createProvider().getPaymentStatus(paymentId)).resolves.toMatchObject({
      providerTransactionId: paymentId,
      amount: 12500,
      currency: 'XOF',
      status: 'succeeded',
      metadata: { reference: 'TXN-TEST-001', description: 'ATEMI test order' },
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({
      ...payload,
      data: { ...payload.data, requested_amount: '12500.50' },
    }));
    await expect(createProvider().getPaymentStatus(paymentId)).rejects.toThrow(
      'invalid XOF amount'
    );
  });

  it.each([
    ['PENDING', 'pending'],
    ['FAILED', 'failed'],
    ['CANCELLED', 'failed'],
  ] as const)('maps provider status %s to %s', async (providerStatus, expectedStatus) => {
    jest.spyOn(global, 'fetch').mockResolvedValue(jsonResponse({
      success: true,
      data: {
        id: paymentId,
        reference: 'TXN-TEST-001',
        transaction_type: 'PAIEMENT',
        flow_direction: 'INBOUND',
        description: 'ATEMI test order',
        requested_amount: '12500.00',
        currency: 'XOF',
        status: providerStatus,
      },
    }));

    await expect(createProvider().getPaymentStatus(paymentId)).resolves.toMatchObject({
      status: expectedStatus,
    });
  });

  it('rejects a verified payment without a provider reference', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(jsonResponse({
      success: true,
      data: {
        id: paymentId,
        transaction_type: 'PAIEMENT',
        flow_direction: 'INBOUND',
        description: 'ATEMI test order',
        requested_amount: '12500.00',
        currency: 'XOF',
        status: 'SUCCESS',
      },
    }));

    await expect(createProvider().getPaymentStatus(paymentId)).rejects.toThrow(
      'missing correlation fields'
    );
  });

  it('produces the same idempotency identity for repeated webhook deliveries', () => {
    const body = JSON.stringify({
      event: 'transaction.success',
      data: { id: paymentId, status: 'SUCCESS' },
    });
    const first = extractSasPayWebhookEvent(body, 'transaction.success', '1796551200');
    const retry = extractSasPayWebhookEvent(body, 'transaction.success', '1796558400');

    expect(first?.id).toBe(retry?.id);
  });

  it('verifies the documented HMAC over the raw body and timestamp', async () => {
    const body = '{"event":"transaction.success","data":{"id":"' + paymentId + '"}}';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', 'unit-test-webhook-secret')
      .update(`${timestamp}.${body}`, 'utf8')
      .digest('hex');

    await expect(createProvider().verifyWebhook(body, signature, timestamp)).resolves.toMatchObject({
      valid: true,
    });
    await expect(createProvider().verifyWebhook(body, '0'.repeat(64), timestamp)).resolves.toMatchObject({
      valid: false,
    });
    await expect(createProvider().verifyWebhook(body, signature, '1')).resolves.toMatchObject({
      valid: false,
    });
  });
});
