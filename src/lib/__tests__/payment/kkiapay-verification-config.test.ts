/** @jest-environment node */

import {
  getKkiaPayVerificationConfig,
  resetPaymentConfig,
} from '@/lib/payment/config';

const originalEnv = {
  PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
  KKIAPAY_PUBLIC_KEY: process.env.KKIAPAY_PUBLIC_KEY,
  KKIAPAY_PRIVATE_KEY: process.env.KKIAPAY_PRIVATE_KEY,
  KKIAPAY_SECRET_KEY: process.env.KKIAPAY_SECRET_KEY,
  KKIAPAY_SANDBOX: process.env.KKIAPAY_SANDBOX,
  KKIAPAY_ALLOW_SANDBOX_PRODUCTION: process.env.KKIAPAY_ALLOW_SANDBOX_PRODUCTION,
  VERCEL_ENV: process.env.VERCEL_ENV,
};

describe('KKiaPay historical verification config', () => {
  afterEach(() => {
    for (const [name, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    resetPaymentConfig();
  });

  it('loads the KKiaPay credentials independently of the active SasPay provider', () => {
    process.env.PAYMENT_PROVIDER = 'saspay';
    process.env.KKIAPAY_PUBLIC_KEY = 'unit-test-public-key';
    process.env.KKIAPAY_PRIVATE_KEY = 'unit-test-private-key';
    process.env.KKIAPAY_SECRET_KEY = 'unit-test-secret-key';
    process.env.KKIAPAY_SANDBOX = 'true';
    process.env.VERCEL_ENV = 'preview';

    expect(getKkiaPayVerificationConfig()).toEqual({
      publicKey: 'unit-test-public-key',
      privateKey: 'unit-test-private-key',
      secretKey: 'unit-test-secret-key',
      sandbox: true,
    });
  });

  it('requires an explicit environment to avoid guessing which KKiaPay account owns a transaction', () => {
    process.env.KKIAPAY_SANDBOX = '';

    expect(() => getKkiaPayVerificationConfig()).toThrow('explicitement défini');
  });

  it('rejects KKiaPay Sandbox verification in production unless explicitly allowed', () => {
    process.env.KKIAPAY_PUBLIC_KEY = 'unit-test-public-key';
    process.env.KKIAPAY_PRIVATE_KEY = 'unit-test-private-key';
    process.env.KKIAPAY_SECRET_KEY = 'unit-test-secret-key';
    process.env.KKIAPAY_SANDBOX = 'true';
    process.env.VERCEL_ENV = 'production';
    delete process.env.KKIAPAY_ALLOW_SANDBOX_PRODUCTION;

    expect(() => getKkiaPayVerificationConfig()).toThrow('interdites sur ce déploiement');
  });
});
