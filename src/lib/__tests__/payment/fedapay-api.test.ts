import {
  createFedaPayPaymentUrl,
  createFedaPayTransaction,
  getFedaPayBaseUrl,
  getFedaPayTransaction,
  normalizeFedaPayPhone,
} from '@/lib/payment/providers/fedapay-api';

describe('FedaPay API helpers', () => {
  const globalWithFetch = globalThis as Omit<typeof globalThis, 'fetch'> & { fetch?: typeof fetch };

  afterEach(() => {
    jest.restoreAllMocks();
    delete globalWithFetch.fetch;
  });

  it('creates a transaction using the official v1 endpoint and accepts its documented response shape', async () => {
    globalWithFetch.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ id: 123, reference: 'FDP-123', status: 'pending' }),
    });

    const transaction = await createFedaPayTransaction({
      apiSecret: 'sk_test_secret',
      baseUrl: 'https://sandbox-api.fedapay.com',
      body: { amount: 5000, currency: { iso: 'XOF' } },
    });

    expect(transaction).toEqual({
      id: '123',
      reference: 'FDP-123',
      status: 'pending',
      paymentUrl: null,
      amount: null,
      currency: null,
      currencyId: null,
      customMetadata: null,
    });
    expect(globalWithFetch.fetch).toHaveBeenCalledWith(
      'https://sandbox-api.fedapay.com/v1/transactions',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer sk_test_secret',
          'Content-Type': 'application/json',
        },
      })
    );
  });

  it('rejects fractional or non-positive XOF transaction amounts before calling FedaPay', async () => {
    const fetch = jest.fn();
    globalWithFetch.fetch = fetch;

    await expect(createFedaPayTransaction({
      apiSecret: 'sk_test_secret',
      baseUrl: 'https://sandbox-api.fedapay.com',
      body: { amount: 5000.5, currency: { iso: 'XOF' } },
    })).rejects.toThrow('nombre entier positif en XOF');
    await expect(createFedaPayTransaction({
      apiSecret: 'sk_test_secret',
      baseUrl: 'https://sandbox-api.fedapay.com',
      body: { amount: 0, currency: { iso: 'XOF' } },
    })).rejects.toThrow('nombre entier positif en XOF');

    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects a non-XOF currency before creating a transaction', async () => {
    const fetch = jest.fn();
    globalWithFetch.fetch = fetch;

    await expect(createFedaPayTransaction({
      apiSecret: 'sk_test_secret',
      baseUrl: 'https://sandbox-api.fedapay.com',
      body: { amount: 5000, currency: { iso: 'EUR' } },
    })).rejects.toThrow('devise de transaction FedaPay doit être XOF');

    expect(fetch).not.toHaveBeenCalled();
  });

  it('creates a hosted payment link through the official transaction token endpoint', async () => {
    globalWithFetch.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ token: 'token-123', url: 'https://checkout.fedapay.com/token-123' }),
    });

    await expect(
      createFedaPayPaymentUrl('123', 'sk_test_secret', 'https://sandbox-api.fedapay.com')
    ).resolves.toBe('https://checkout.fedapay.com/token-123');
    expect(globalWithFetch.fetch).toHaveBeenCalledWith(
      'https://sandbox-api.fedapay.com/v1/transactions/123/token',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('retrieves a transaction by its numeric provider ID and unwraps the API response', async () => {
    globalWithFetch.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        'v1/transaction': {
          id: 123,
          reference: 'FDP-123',
          status: 'approved',
          payment_url: 'https://checkout.fedapay.com/token-123',
          amount: 5000,
          currency: { iso: 'XOF' },
          currency_id: 1,
          custom_metadata: { payment_id: 'payment-1' },
        },
      }),
    });

    await expect(
      getFedaPayTransaction('123', 'sk_test_secret', 'https://sandbox-api.fedapay.com')
    ).resolves.toEqual({
      id: '123',
      reference: 'FDP-123',
      status: 'approved',
      paymentUrl: 'https://checkout.fedapay.com/token-123',
      amount: 5000,
      currency: 'XOF',
      currencyId: 1,
      customMetadata: { payment_id: 'payment-1' },
    });
  });

  it('rejects invalid IDs, insecure payment URLs, and failed API responses', async () => {
    await expect(
      getFedaPayTransaction('FDP-123', 'sk_test_secret', 'https://sandbox-api.fedapay.com')
    ).rejects.toThrow('identifiant de transaction FedaPay est invalide');

    globalWithFetch.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ url: 'http://checkout.fedapay.com/token-123' }),
    });
    await expect(
      createFedaPayPaymentUrl('123', 'sk_test_secret', 'https://sandbox-api.fedapay.com')
    ).rejects.toThrow('lien de paiement non sécurisé');

    globalWithFetch.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    await expect(
      createFedaPayPaymentUrl('123', 'sk_test_secret', 'https://sandbox-api.fedapay.com')
    ).rejects.toThrow('HTTP 503');
  });

  it('rejects payment links outside FedaPay domains', async () => {
    globalWithFetch.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ url: 'https://checkout.fedapay.com.evil.example/token-123' }),
    });

    await expect(
      createFedaPayPaymentUrl('123', 'sk_test_secret', 'https://sandbox-api.fedapay.com')
    ).rejects.toThrow('non sécurisé ou non autorisé');
  });

  it('selects the environment from the FedaPay secret key', () => {
    expect(getFedaPayBaseUrl('sk_test_example')).toBe('https://sandbox-api.fedapay.com');
    expect(getFedaPayBaseUrl('sk_live_example')).toBe('https://api.fedapay.com');
    expect(() => getFedaPayBaseUrl('invalid')).toThrow('clé secrète FedaPay');
  });

  it.each([
    ['+229 01 90 12 34 56', 'BJ', '90123456'],
    ['+225 07 00 00 00 00', 'CI', '0700000000'],
    ['+228 90 12 34 56', 'TG', '90123456'],
  ])('normalizes %s for %s', (phone, country, expected) => {
    expect(normalizeFedaPayPhone(phone, country)).toBe(expected);
  });

  it('rejects invalid numbers and unsupported country codes', () => {
    expect(normalizeFedaPayPhone('123', 'BJ')).toBeNull();
    expect(normalizeFedaPayPhone('+234 801 234 5678', 'NG')).toBeNull();
  });
});
