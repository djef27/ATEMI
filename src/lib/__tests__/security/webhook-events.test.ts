import {
  parseEvent,
  extractTransactionId,
  extractFedaPayTransactionId,
  extractAmountCurrency,
  resolveFedaPayCurrency,
  extractPaymentMethod,
} from '@/lib/payment/webhook-events';

describe('FedaPay webhook event decoding', () => {
  it('parses a FedaPay envelope and unwraps its entity', () => {
    expect(parseEvent(
      JSON.stringify({
        id: 'evt_1',
        type: 'transaction.approved',
        entity: JSON.stringify({ reference: 'FDP-1', amount: 5000, currency_id: 1 }),
      }),
      'fedapay'
    )).toMatchObject({
      id: 'evt_1',
      type: 'transaction.approved',
      data: { reference: 'FDP-1', amount: 5000 },
    });
  });

  it('accepts an object-shaped transaction entity', () => {
    expect(parseEvent(
      JSON.stringify({
        id: 123,
        type: 'transaction.approved',
        entity: { id: 456, reference: 'FDP-456', amount: 5000, currency_id: 1 },
      }),
      'fedapay'
    )).toMatchObject({
      id: '123',
      type: 'transaction.approved',
      data: { id: 456, reference: 'FDP-456', amount: 5000 },
    });
  });

  it('parses the official FedaPay event name and extracts the provider transaction ID', () => {
    const body = JSON.stringify({
      id: 987,
      name: 'transaction.approved',
      entity: { id: 456, reference: 'FDP-456', amount: 5000, currency_id: 1 },
    });

    expect(parseEvent(body, 'fedapay')).toMatchObject({
      id: '987',
      type: 'transaction.approved',
    });
    expect(extractFedaPayTransactionId({ id: 456 })).toBe('456');
  });

  it('rejects malformed or unsupported provider events', () => {
    expect(parseEvent('not-json', 'fedapay')).toBeNull();
    expect(parseEvent(JSON.stringify({ id: 'evt_1', type: 'transaction.approved', entity: 'invalid' }), 'fedapay')).toBeNull();
    expect(parseEvent(JSON.stringify({ id: 'evt_1', type: 'transaction.approved', entity: [] }), 'fedapay')).toBeNull();
    expect(parseEvent(JSON.stringify({ id: 'evt_1', type: 'transaction.approved', entity: {} }), 'saspay')).toBeNull();
    expect(parseEvent('null', 'fedapay')).toBeNull();
  });

  it('extracts FedaPay reference, amount and payment method', () => {
    const data = { reference: 'FDP-1', id: 42, amount: 5000, currency_id: 1, mode: 'mtn' };

    expect(extractTransactionId(data, 'fedapay')).toBe('FDP-1');
    expect(extractAmountCurrency(data, 'fedapay')).toEqual({ amount: 5000, currency: null });
    expect(extractPaymentMethod(data, 'fedapay')).toBe('mtn');
  });

  it('accepts explicit XOF currency data and rejects non-string event types', () => {
    expect(extractAmountCurrency(
      { amount: 5000, currency: { iso: 'xof' } },
      'fedapay'
    )).toEqual({ amount: 5000, currency: 'XOF' });
    expect(extractAmountCurrency(
      { amount: 5000, currency: { iso: 'EUR' }, currency_id: 1 },
      'fedapay'
    )).toEqual({ amount: 5000, currency: null });
    expect(parseEvent(
      JSON.stringify({ id: 'evt-1', type: 42, entity: {} }),
      'fedapay'
    )).toBeNull();
  });

  it('rejects an unknown currency and ignores retired providers', () => {
    expect(extractAmountCurrency({ amount: 5000, currency_id: 1 }, 'fedapay')).toEqual({
      amount: 5000,
      currency: null,
    });
    expect(extractTransactionId({ reference: 'CP-1' }, 'cinetpay')).toBeNull();
    expect(extractAmountCurrency({ cpm_amount: 7500 }, 'cinetpay')).toEqual({
      amount: null,
      currency: null,
    });
    expect(extractPaymentMethod({}, 'saspay')).toBe('webhook');
  });

  it('resolves XOF without assuming a universal FedaPay currency ID', () => {
    expect(resolveFedaPayCurrency(
      { currency_id: 73 },
      { currency: null, currencyId: 73 },
      'XOF'
    )).toBe('XOF');
    expect(resolveFedaPayCurrency(
      { currency_id: 74, currency: { iso: 'XOF' } },
      { currency: null, currencyId: 73 },
      'XOF'
    )).toBeNull();
    expect(resolveFedaPayCurrency(
      { currency: { iso: 'EUR' }, currency_id: 73 },
      { currency: null, currencyId: 73 },
      'XOF'
    )).toBeNull();
    expect(resolveFedaPayCurrency(
      { currency_id: 73 },
      { currency: null, currencyId: null },
      'XOF'
    )).toBeNull();
  });
});
