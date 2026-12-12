import { getPaymentMethods } from '@/lib/payment/countries';

describe('active payment methods', () => {
  const nodeEnvKey: string = 'NODE_ENV';
  const originalProvider = process.env.PAYMENT_PROVIDER;
  const originalNodeEnv = process.env[nodeEnvKey];

  afterEach(() => {
    if (originalProvider === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = originalProvider;
    if (originalNodeEnv === undefined) delete process.env[nodeEnvKey];
    else process.env[nodeEnvKey] = originalNodeEnv;
  });

  it('exposes FedaPay checkout for supported countries', () => {
    process.env.PAYMENT_PROVIDER = 'fedapay';

    expect(getPaymentMethods('BJ')).toMatchObject({
      provider: 'fedapay',
      paymentMethods: [{ id: 'mobile_money', displayName: 'Paiement via FedaPay', enabled: true }],
    });
  });

  it('exposes KKiaPay checkout for supported countries', () => {
    process.env.PAYMENT_PROVIDER = 'kkiapay';

    expect(getPaymentMethods('BJ')).toMatchObject({
      provider: 'kkiapay',
      paymentMethods: [{ id: 'mobile_money', displayName: 'Paiement via KKiaPay', enabled: true }],
    });
  });

  it('exposes SasPay checkout for supported countries', () => {
    process.env.PAYMENT_PROVIDER = 'saspay';

    expect(getPaymentMethods('BJ')).toMatchObject({
      provider: 'saspay',
      paymentMethods: [{ id: 'mobile_money', displayName: 'Paiement via SasPay', enabled: true }],
    });
  });

  it('does not expose SasPay outside Benin while the adapter is BJ-only', () => {
    process.env.PAYMENT_PROVIDER = 'saspay';

    expect(getPaymentMethods('CI')).toBeNull();
    expect(getPaymentMethods('TG')).toBeNull();
  });

  it.each(['cinetpay'])('does not expose retired provider %s', (provider) => {
    process.env.PAYMENT_PROVIDER = provider;

    expect(getPaymentMethods('BJ')).toBeNull();
  });

  it('does not expose the mock payment method in production', () => {
    process.env.PAYMENT_PROVIDER = 'mock';
    process.env[nodeEnvKey] = 'production';

    expect(getPaymentMethods('BJ')).toBeNull();
  });
});
