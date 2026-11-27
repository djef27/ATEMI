/**
 * Pure helpers for provider webhook event decoding.
 *
 * Extracted from the webhook route so parsing / amount / currency rules are
 * unit-testable without spinning up a route. No behavior change.
 */

export interface ParsedWebhookEvent {
  id: string;
  type: string;
  data: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseEvent(
  body: string,
  provider: string
): ParsedWebhookEvent | null {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return null;
  }

  if (!isRecord(raw)) return null;
  const type = typeof raw.name === 'string' ? raw.name : raw.type;

  if (
    provider !== 'fedapay' ||
    (typeof raw.id !== 'string' && typeof raw.id !== 'number') ||
    !String(raw.id) ||
    typeof type !== 'string' ||
    !type
  ) return null;
  let entity: unknown = raw.entity;
  if (typeof entity === 'string') {
    try {
      entity = JSON.parse(entity);
    } catch {
      return null;
    }
  }
  if (!isRecord(entity)) return null;
  return {
    id: String(raw.id),
    type,
    data: entity,
  };
}

export function extractTransactionId(data: Record<string, unknown>, provider: string): string | null {
  if (provider !== 'fedapay') return null;
  if (typeof data.reference === 'string' && data.reference) return data.reference;
  if (typeof data.id === 'number' || typeof data.id === 'string') {
    const id = String(data.id);
    return id || null;
  }
  return null;
}

export function extractFedaPayTransactionId(data: Record<string, unknown>): string | null {
  const id = data.id;
  return typeof id === 'number' || typeof id === 'string'
    ? /^\d+$/.test(String(id)) ? String(id) : null
    : null;
}

export function extractAmountCurrency(
  data: Record<string, unknown>,
  provider: string
): { amount: number | null; currency: string | null } {
  if (provider !== 'fedapay') return { amount: null, currency: null };
  const amount = typeof data.amount === 'number' ? data.amount : null;
  const currencyValue = data.currency;
  const currencyIso = typeof currencyValue === 'string'
    ? currencyValue
    : isRecord(currencyValue) && typeof currencyValue.iso === 'string'
      ? currencyValue.iso
      : null;
  const currency = currencyIso?.toUpperCase() === 'XOF' ? 'XOF' : null;
  return { amount, currency };
}

export function resolveFedaPayCurrency(
  eventData: Record<string, unknown>,
  transaction: { currency: string | null; currencyId: number | null },
  expectedCurrency: string
): string | null {
  if (
    transaction.currencyId !== null &&
    typeof eventData.currency_id === 'number' &&
    transaction.currencyId !== eventData.currency_id
  ) return null;

  const eventCurrencyValue = eventData.currency;
  const eventCurrencyIso = typeof eventCurrencyValue === 'string'
    ? eventCurrencyValue
    : isRecord(eventCurrencyValue) && typeof eventCurrencyValue.iso === 'string'
      ? eventCurrencyValue.iso
      : null;
  const hasEventCurrency = Object.prototype.hasOwnProperty.call(eventData, 'currency');
  if (hasEventCurrency && eventCurrencyIso?.toUpperCase() !== 'XOF') return null;

  if (transaction.currency !== null) {
    return transaction.currency.toUpperCase() === 'XOF' ? 'XOF' : null;
  }
  if (eventCurrencyIso !== null) {
    return eventCurrencyIso.toUpperCase() === 'XOF' ? 'XOF' : null;
  }

  // FedaPay's transaction retrieval schema may expose only currency_id.
  // This integration always creates XOF transactions; compare the provider
  // event ID when present without assuming a universal numeric ID for XOF.
  return expectedCurrency === 'XOF' && transaction.currencyId !== null
    ? 'XOF'
    : null;
}

export function extractPaymentMethod(data: Record<string, unknown>, provider: string): string {
  if (provider !== 'fedapay') return 'webhook';
  return typeof data.mode === 'string'
    ? data.mode
    : typeof data.channel === 'string'
      ? data.channel
      : 'webhook';
}