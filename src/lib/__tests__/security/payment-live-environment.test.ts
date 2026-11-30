/** @jest-environment node */

import { getPaymentConfig, resetPaymentConfig } from '@/lib/payment/config';

/**
 * PAY-005: a Vercel production deployment must be treated as live even when
 * NODE_ENV does not say "production" (edge/serverless runtimes).
 */
describe('PAY-005 — live payment environment detection', () => {
  const envKeys = [
    'NODE_ENV',
    'VERCEL_ENV',
    'PAYMENT_PROVIDER',
    'PAYMENT_API_SECRET',
    'PAYMENT_WEBHOOK_SECRET',
    'PAYMENT_FEDAPAY_LIVE_ENABLED',
    'PAYMENT_API_KEY',
  ] as const;
  const original: Record<string, string | undefined> = {};
  // Node's type declarations mark NODE_ENV as read-only; tests mutate it via
  // the ordinary index signature so the environment can be restored safely.
  const env = process.env as Record<string, string | undefined>;

  beforeEach(() => {
    for (const key of envKeys) original[key] = env[key];
    env.NODE_ENV = 'test';
    delete env.PAYMENT_FEDAPAY_LIVE_ENABLED;
    delete env.PAYMENT_API_KEY;
    resetPaymentConfig();
  });

  afterEach(() => {
    for (const key of envKeys) {
      if (original[key] === undefined) delete env[key];
      else env[key] = original[key];
    }
    resetPaymentConfig();
  });

  it('rejects PAYMENT_PROVIDER=mock on a Vercel production deployment even when NODE_ENV=test', () => {
    process.env.VERCEL_ENV = 'production';
    process.env.PAYMENT_PROVIDER = 'mock';

    expect(() => getPaymentConfig()).toThrow('prestataire réel');
  });

  it('rejects FedaPay sandbox keys on a Vercel production deployment even when NODE_ENV=test', () => {
    process.env.VERCEL_ENV = 'production';
    process.env.PAYMENT_PROVIDER = 'fedapay';
    // Dummy fixture value, never a real credential.
    process.env.PAYMENT_API_SECRET = 'sk_test_ci_fixture';
    process.env.PAYMENT_WEBHOOK_SECRET = 'whsec_ci_fixture';

    expect(() => getPaymentConfig()).toThrow('sandbox');
  });

  it('still allows sandbox keys outside a live environment', () => {
    process.env.VERCEL_ENV = 'preview';
    process.env.PAYMENT_PROVIDER = 'fedapay';
    process.env.PAYMENT_API_SECRET = 'sk_test_ci_fixture';
    process.env.PAYMENT_WEBHOOK_SECRET = 'whsec_ci_fixture';

    expect(getPaymentConfig()).toMatchObject({ provider: 'fedapay', sandbox: true });
  });
});
