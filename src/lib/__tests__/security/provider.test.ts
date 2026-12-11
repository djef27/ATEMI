/**
 * Payment provider abstraction tests.
 *
 * Tests the provider adapter layer:
 * - Mock provider behavior
 * - Provider factory
 * - Config validation
 * - Provider interface compliance
 */

describe('Payment Provider Abstraction', () => {
  describe('MockPaymentProvider', () => {
    it('returns name "mock"', async () => {
      const { MockPaymentProvider } = await import('@/lib/payment/providers/mock');
      const provider = new MockPaymentProvider();
      expect(provider.name).toBe('mock');
    });

    it('verifyWebhook always returns valid', async () => {
      const { MockPaymentProvider } = await import('@/lib/payment/providers/mock');
      const provider = new MockPaymentProvider();
      const result = await provider.verifyWebhook('payload', 'sig', '123');
      expect(result.valid).toBe(true);
    });

    it('getPaymentStatus always returns succeeded', async () => {
      const { MockPaymentProvider } = await import('@/lib/payment/providers/mock');
      const provider = new MockPaymentProvider();
      const result = await provider.getPaymentStatus('txn-123');
      expect(result.status).toBe('succeeded');
      expect(result.currency).toBe('XOF');
    });

    it('tracks processed events', async () => {
      const { MockPaymentProvider } = await import('@/lib/payment/providers/mock');
      const provider = new MockPaymentProvider();

      expect(await provider.isEventProcessed('evt-1')).toBe(false);

      await provider.markEventProcessed('evt-1');
      expect(await provider.isEventProcessed('evt-1')).toBe(true);
      expect(await provider.isEventProcessed('evt-2')).toBe(false);
    });

    it('reset clears processed events', async () => {
      const { MockPaymentProvider } = await import('@/lib/payment/providers/mock');
      const provider = new MockPaymentProvider();

      await provider.markEventProcessed('evt-1');
      provider.reset();
      expect(await provider.isEventProcessed('evt-1')).toBe(false);
    });
  });

  describe('Provider Factory', () => {
    it('returns MockPaymentProvider when PAYMENT_PROVIDER=mock', async () => {
      process.env.PAYMENT_PROVIDER = 'mock';
      const { getPaymentProvider, resetPaymentProvider } = await import('@/lib/payment/providers');
      const { resetPaymentConfig } = await import('@/lib/payment/config');

      resetPaymentConfig();
      resetPaymentProvider();

      const provider = getPaymentProvider();
      expect(provider.name).toBe('mock');

      resetPaymentConfig();
    });

    it('returns the KKiaPay adapter when PAYMENT_PROVIDER=kkiapay', async () => {
      process.env.PAYMENT_PROVIDER = 'kkiapay';
      process.env.KKIAPAY_PUBLIC_KEY = 'public-test';
      process.env.KKIAPAY_PRIVATE_KEY = 'private-test';
      process.env.KKIAPAY_SECRET_KEY = 'secret-test';
      process.env.KKIAPAY_SANDBOX = 'true';
      const { getPaymentProvider, resetPaymentProvider } = await import('@/lib/payment/providers');
      const { resetPaymentConfig } = await import('@/lib/payment/config');

      resetPaymentConfig();
      resetPaymentProvider();

      expect(getPaymentProvider().name).toBe('kkiapay');

      resetPaymentConfig();
      resetPaymentProvider();
      delete process.env.KKIAPAY_PUBLIC_KEY;
      delete process.env.KKIAPAY_PRIVATE_KEY;
      delete process.env.KKIAPAY_SECRET_KEY;
      delete process.env.KKIAPAY_SANDBOX;
    });

    it('returns the FedaPay adapter when PAYMENT_PROVIDER=fedapay', async () => {
      const originalEnv = {
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        PAYMENT_API_SECRET: process.env.PAYMENT_API_SECRET,
        PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET,
      };
      process.env.PAYMENT_PROVIDER = 'fedapay';
      process.env.PAYMENT_API_SECRET = 'fedapay-secret';
      process.env.PAYMENT_WEBHOOK_SECRET = 'fedapay-webhook';

      const { getPaymentProvider, resetPaymentProvider } = await import('@/lib/payment/providers');
      const { resetPaymentConfig } = await import('@/lib/payment/config');
      resetPaymentConfig();
      resetPaymentProvider();

      try {
        expect(getPaymentProvider().name).toBe('fedapay');
      } finally {
        resetPaymentConfig();
        resetPaymentProvider();
        for (const [name, value] of Object.entries(originalEnv)) {
          if (value === undefined) delete process.env[name];
          else process.env[name] = value;
        }
      }
    });

    it('rejects an unsupported provider instead of silently using mock', async () => {
      const { getPaymentProvider, resetPaymentProvider } = await import('@/lib/payment/providers');
      const { resetPaymentConfig } = await import('@/lib/payment/config');
      const originalProvider = process.env.PAYMENT_PROVIDER;

      try {
        for (const provider of ['unsupported', 'cinetpay', 'saspayx']) {
          process.env.PAYMENT_PROVIDER = provider;
          resetPaymentConfig();
          resetPaymentProvider();
          expect(() => getPaymentProvider()).toThrow('PAYMENT_PROVIDER inconnu');
        }
      } finally {
        if (originalProvider === undefined) delete process.env.PAYMENT_PROVIDER;
        else process.env.PAYMENT_PROVIDER = originalProvider;
        resetPaymentConfig();
        resetPaymentProvider();
      }
    });
  });

  describe('Payment Config', () => {
    it('getPaymentConfig returns mock config when PAYMENT_PROVIDER=mock', async () => {
      process.env.PAYMENT_PROVIDER = 'mock';
      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');

      resetPaymentConfig();
      const config = getPaymentConfig();

      expect(config.provider).toBe('mock');
      expect(config.isMock).toBe(true);

      resetPaymentConfig();
    });

    it('getPaymentConfig returns real config when PAYMENT_PROVIDER=fedapay', async () => {
      process.env.PAYMENT_PROVIDER = 'fedapay';
      process.env.PAYMENT_API_KEY = 'pk_test_xxx';
      process.env.PAYMENT_API_SECRET = 'sk_test_xxx';
      process.env.PAYMENT_WEBHOOK_SECRET = 'whsec_xxx';

      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');

      resetPaymentConfig();
      const config = getPaymentConfig();

      expect(config.provider).toBe('fedapay');
      expect(config.isMock).toBe(false);
      expect(config.sandbox).toBe(true);
      expect(config.apiKey).toBe('pk_test_xxx');

      resetPaymentConfig();
    });

    it('requires the FedaPay webhook secret in production but not its unused public key', async () => {
      const originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        PAYMENT_API_KEY: process.env.PAYMENT_API_KEY,
        PAYMENT_API_SECRET: process.env.PAYMENT_API_SECRET,
        PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET,
        PAYMENT_FEDAPAY_LIVE_ENABLED: process.env.PAYMENT_FEDAPAY_LIVE_ENABLED,
      };
      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');
      const nodeEnvKey: string = 'NODE_ENV';

      try {
        process.env[nodeEnvKey] = 'production';
        process.env.VERCEL_ENV = 'production';
        process.env.PAYMENT_PROVIDER = 'fedapay';
        delete process.env.PAYMENT_API_KEY;
        process.env.PAYMENT_API_SECRET = 'sk_live_test';
        process.env.PAYMENT_WEBHOOK_SECRET = 'whsec_test';
        delete process.env.PAYMENT_FEDAPAY_LIVE_ENABLED;
        resetPaymentConfig();

        expect(() => getPaymentConfig()).toThrow('paiements FedaPay live sont désactivés');

        process.env.PAYMENT_FEDAPAY_LIVE_ENABLED = 'true';
        resetPaymentConfig();
        expect(getPaymentConfig()).toMatchObject({
          provider: 'fedapay',
          apiKey: '',
          apiSecret: 'sk_live_test',
          webhookSecret: 'whsec_test',
        });

        delete process.env.PAYMENT_WEBHOOK_SECRET;
        resetPaymentConfig();
        expect(() => getPaymentConfig()).toThrow('PAYMENT_WEBHOOK_SECRET');
      } finally {
        for (const [key, value] of Object.entries(originalEnv)) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
        resetPaymentConfig();
      }
    });

    it('rejects FedaPay Live credentials outside Vercel Production', async () => {
      const originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        PAYMENT_API_SECRET: process.env.PAYMENT_API_SECRET,
        PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET,
        PAYMENT_FEDAPAY_LIVE_ENABLED: process.env.PAYMENT_FEDAPAY_LIVE_ENABLED,
      };
      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');

      try {
        const nodeEnvKey: string = 'NODE_ENV';
        process.env[nodeEnvKey] = 'production';
        process.env.VERCEL_ENV = 'preview';
        process.env.PAYMENT_PROVIDER = 'fedapay';
        process.env.PAYMENT_API_SECRET = 'sk_live_test';
        process.env.PAYMENT_WEBHOOK_SECRET = 'wh_test';
        process.env.PAYMENT_FEDAPAY_LIVE_ENABLED = 'true';
        resetPaymentConfig();

        expect(() => getPaymentConfig()).toThrow('hors de Vercel Production');

        delete process.env.VERCEL_ENV;
        resetPaymentConfig();
        expect(() => getPaymentConfig()).toThrow('hors de Vercel Production');
      } finally {
        for (const [name, value] of Object.entries(originalEnv)) {
          if (value === undefined) delete process.env[name];
          else process.env[name] = value;
        }
        resetPaymentConfig();
      }
    });

    it('loads KKiaPay credentials without exposing private keys as the public key', async () => {
      process.env.PAYMENT_PROVIDER = 'kkiapay';
      process.env.KKIAPAY_PUBLIC_KEY = 'public-test';
      process.env.KKIAPAY_PRIVATE_KEY = 'private-test';
      process.env.KKIAPAY_SECRET_KEY = 'secret-test';
      process.env.KKIAPAY_SANDBOX = 'true';
      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');

      resetPaymentConfig();
      const config = getPaymentConfig();

      expect(config).toMatchObject({
        provider: 'kkiapay',
        apiKey: 'public-test',
        privateKey: 'private-test',
        secretKey: 'secret-test',
        sandbox: true,
      });

      resetPaymentConfig();
      delete process.env.KKIAPAY_PUBLIC_KEY;
      delete process.env.KKIAPAY_PRIVATE_KEY;
      delete process.env.KKIAPAY_SECRET_KEY;
      delete process.env.KKIAPAY_SANDBOX;
    });

    it('rejects KKiaPay Sandbox credentials in production', async () => {
      const originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        KKIAPAY_PUBLIC_KEY: process.env.KKIAPAY_PUBLIC_KEY,
        KKIAPAY_PRIVATE_KEY: process.env.KKIAPAY_PRIVATE_KEY,
        KKIAPAY_SECRET_KEY: process.env.KKIAPAY_SECRET_KEY,
        KKIAPAY_SANDBOX: process.env.KKIAPAY_SANDBOX,
      };
      const nodeEnvKey: string = 'NODE_ENV';
      process.env[nodeEnvKey] = 'production';
      process.env.VERCEL_ENV = 'production';
      process.env.PAYMENT_PROVIDER = 'kkiapay';
      process.env.KKIAPAY_PUBLIC_KEY = 'public-test';
      process.env.KKIAPAY_PRIVATE_KEY = 'private-test';
      process.env.KKIAPAY_SECRET_KEY = 'secret-test';
      process.env.KKIAPAY_SANDBOX = 'true';

      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');
      resetPaymentConfig();

      try {
        expect(() => getPaymentConfig()).toThrow('KKiaPay Sandbox ne peuvent pas être utilisées en production');
      } finally {
        resetPaymentConfig();
        for (const [name, value] of Object.entries(originalEnv)) {
          if (value === undefined) delete process.env[name];
          else process.env[name] = value;
        }
      }
    });

    it('allows KKiaPay Sandbox credentials in a Vercel Preview deployment', async () => {
      const originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        KKIAPAY_PUBLIC_KEY: process.env.KKIAPAY_PUBLIC_KEY,
        KKIAPAY_PRIVATE_KEY: process.env.KKIAPAY_PRIVATE_KEY,
        KKIAPAY_SECRET_KEY: process.env.KKIAPAY_SECRET_KEY,
        KKIAPAY_SANDBOX: process.env.KKIAPAY_SANDBOX,
      };
      const nodeEnvKey: string = 'NODE_ENV';
      process.env[nodeEnvKey] = 'production';
      process.env.VERCEL_ENV = 'preview';
      process.env.PAYMENT_PROVIDER = 'kkiapay';
      process.env.KKIAPAY_PUBLIC_KEY = 'public-test';
      process.env.KKIAPAY_PRIVATE_KEY = 'private-test';
      process.env.KKIAPAY_SECRET_KEY = 'secret-test';
      process.env.KKIAPAY_SANDBOX = 'true';

      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');
      resetPaymentConfig();

      try {
        expect(getPaymentConfig()).toMatchObject({
          provider: 'kkiapay',
          sandbox: true,
          isProduction: true,
        });
      } finally {
        resetPaymentConfig();
        for (const [name, value] of Object.entries(originalEnv)) {
          if (value === undefined) delete process.env[name];
          else process.env[name] = value;
        }
      }
    });

    it('defaults KKiaPay Preview deployments to Sandbox when the mode is unset', async () => {
      const originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        KKIAPAY_PUBLIC_KEY: process.env.KKIAPAY_PUBLIC_KEY,
        KKIAPAY_PRIVATE_KEY: process.env.KKIAPAY_PRIVATE_KEY,
        KKIAPAY_SECRET_KEY: process.env.KKIAPAY_SECRET_KEY,
        KKIAPAY_SANDBOX: process.env.KKIAPAY_SANDBOX,
      };
      const nodeEnvKey: string = 'NODE_ENV';
      process.env[nodeEnvKey] = 'production';
      process.env.VERCEL_ENV = 'preview';
      process.env.PAYMENT_PROVIDER = 'kkiapay';
      process.env.KKIAPAY_PUBLIC_KEY = 'public-test';
      process.env.KKIAPAY_PRIVATE_KEY = 'private-test';
      process.env.KKIAPAY_SECRET_KEY = 'secret-test';
      delete process.env.KKIAPAY_SANDBOX;

      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');
      resetPaymentConfig();

      try {
        expect(getPaymentConfig()).toMatchObject({
          provider: 'kkiapay',
          sandbox: true,
          isProduction: true,
        });
      } finally {
        resetPaymentConfig();
        for (const [name, value] of Object.entries(originalEnv)) {
          if (value === undefined) delete process.env[name];
          else process.env[name] = value;
        }
      }
    });

    it('allows KKiaPay Sandbox in production when explicitly opted in', async () => {
      const originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        KKIAPAY_PUBLIC_KEY: process.env.KKIAPAY_PUBLIC_KEY,
        KKIAPAY_PRIVATE_KEY: process.env.KKIAPAY_PRIVATE_KEY,
        KKIAPAY_SECRET_KEY: process.env.KKIAPAY_SECRET_KEY,
        KKIAPAY_SANDBOX: process.env.KKIAPAY_SANDBOX,
        KKIAPAY_ALLOW_SANDBOX_PRODUCTION: process.env.KKIAPAY_ALLOW_SANDBOX_PRODUCTION,
      };
      const nodeEnvKey: string = 'NODE_ENV';
      process.env[nodeEnvKey] = 'production';
      process.env.VERCEL_ENV = 'production';
      process.env.PAYMENT_PROVIDER = 'kkiapay';
      process.env.KKIAPAY_PUBLIC_KEY = 'public-test';
      process.env.KKIAPAY_PRIVATE_KEY = 'private-test';
      process.env.KKIAPAY_SECRET_KEY = 'secret-test';
      process.env.KKIAPAY_SANDBOX = 'true';
      process.env.KKIAPAY_ALLOW_SANDBOX_PRODUCTION = 'true';

      const { getPaymentConfig, resetPaymentConfig } = await import('@/lib/payment/config');
      resetPaymentConfig();

      try {
        expect(getPaymentConfig()).toMatchObject({
          provider: 'kkiapay',
          sandbox: true,
          isProduction: true,
        });
      } finally {
        resetPaymentConfig();
        for (const [name, value] of Object.entries(originalEnv)) {
          if (value === undefined) delete process.env[name];
          else process.env[name] = value;
        }
      }
    });
  });

  describe('Provider interface compliance', () => {
    it('MockPaymentProvider implements all required methods', async () => {
      const { MockPaymentProvider } = await import('@/lib/payment/providers/mock');
      const provider = new MockPaymentProvider();

      expect(typeof provider.verifyWebhook).toBe('function');
      expect(typeof provider.getPaymentStatus).toBe('function');
      expect(typeof provider.isEventProcessed).toBe('function');
      expect(typeof provider.markEventProcessed).toBe('function');
    });

    it('provider has readonly name', async () => {
      const { MockPaymentProvider } = await import('@/lib/payment/providers/mock');
      const provider = new MockPaymentProvider();

      expect(provider.name).toBe('mock');
    });
  });

  describe('PROVIDER_EVENT_MAP', () => {
    it('maps FedaPay events correctly', async () => {
      const { PROVIDER_EVENT_MAP } = await import('@/lib/payment/types');

      expect(PROVIDER_EVENT_MAP['transaction.approved']).toBe('payment_confirmed');
      expect(PROVIDER_EVENT_MAP['transaction.declined']).toBe('payment_failed');
      expect(PROVIDER_EVENT_MAP['transaction.canceled']).toBe('payment_failed');
    });

    it('does not trust events from providers that are not configured', async () => {
      const { PROVIDER_EVENT_MAP } = await import('@/lib/payment/types');

      expect(PROVIDER_EVENT_MAP['payment_intent.succeeded']).toBeUndefined();
      expect(PROVIDER_EVENT_MAP['charge.success']).toBeUndefined();
      expect(PROVIDER_EVENT_MAP['transaction.success']).toBeUndefined();
    });
  });
});
