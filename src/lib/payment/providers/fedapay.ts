/**
 * FedaPayPaymentProvider — concrete adapter for FedaPay.
 *
 * FedaPay payment methods depend on country and merchant account activation.
 *
 * API documentation: https://docs.fedapay.com/
 *
 * Hosted checkout requires the server-side PAYMENT_API_SECRET and the
 * PAYMENT_WEBHOOK_SECRET. PAYMENT_API_KEY is optional and unused by this flow.
 *
 * WEBHOOK EVENTS:
 * - transaction.approved → payment confirmed
 * - transaction.declined → payment failed
 * - transaction.canceled → payment failed
 *
 * AMOUNT FORMAT: FedaPay uses integer amounts for XOF.
 *
 * SIGNATURE: FedaPay sends signature in x-fedapay-signature header.
 * Format: "t=<timestamp>,s=<signature>"
 * The signature is HMAC-SHA256 over `${timestamp}.${rawBody}` and is compared
 * in constant time. The timestamp tolerance is symmetric: a webhook signed
 * with a clock running ahead must be rejected just like a stale one.
 */

import { createHmac, timingSafeEqual } from 'crypto';
import type { PaymentProvider, PaymentConfirmation, WebhookVerificationResult } from '../types';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { getFedaPayBaseUrl, getFedaPayTransaction } from './fedapay-api';

const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300;

interface FedaPayConfig {
  apiKey: string;
  apiSecret: string;
  webhookSecret: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Verify the FedaPay signature against the untouched request body.
 * Returns false on any malformed header, unsafe timestamp or bad signature.
 */
function verifyWebhookSignature(
  rawBody: string,
  header: string,
  secret: string
): boolean {
  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const part of header.split(',')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 't') {
      if (!/^\d+$/.test(value)) return false;
      timestamp = Number(value);
    } else if (key === 's') {
      signatures.push(value);
    }
  }

  if (timestamp === null || !Number.isSafeInteger(timestamp) || signatures.length === 0) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestamp) > WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');
  const expectedBuffer = Buffer.from(expected, 'utf8');

  return signatures.some((signature) => {
    if (!/^[0-9a-fA-F]{64}$/.test(signature)) return false;
    const candidate = Buffer.from(signature.toLowerCase(), 'utf8');
    return candidate.length === expectedBuffer.length &&
      timingSafeEqual(candidate, expectedBuffer);
  });
}

export class FedaPayPaymentProvider implements PaymentProvider {
  readonly name = 'fedapay';

  private config: FedaPayConfig;

  constructor(config: FedaPayConfig) {
    this.config = config;
  }

  async verifyWebhook(
    payload: string,
    signature: string | null,
    _timestamp: string | null
  ): Promise<WebhookVerificationResult> {
    if (!signature) {
      return { valid: false, event: null, error: 'Signature manquante' };
    }

    if (!verifyWebhookSignature(payload, signature, this.config.webhookSecret)) {
      return {
        valid: false,
        event: null,
        error: 'Signature FedaPay invalide',
      };
    }

    return { valid: true, event: null };
  }

  async getPaymentStatus(
    providerTransactionId: string
  ): Promise<PaymentConfirmation> {
    const transaction = await getFedaPayTransaction(
      providerTransactionId,
      this.config.apiSecret,
      getFedaPayBaseUrl(this.config.apiSecret)
    );
    if (transaction.amount === null) {
      throw new Error('FedaPay n’a pas retourné le montant de la transaction');
    }
    if (!transaction.currency) {
      throw new Error('FedaPay n’a pas retourné la devise ISO de la transaction');
    }

    const status = (transaction.status || '').toLowerCase();
    return {
      providerTransactionId: transaction.id,
      amount: transaction.amount,
      currency: transaction.currency,
      status: status === 'approved'
        ? 'succeeded'
        : ['declined', 'canceled', 'cancelled', 'failed', 'expired'].includes(status)
          ? 'failed'
          : 'pending',
      paidAt: null,
    };
  }

  async isEventProcessed(eventId: string): Promise<boolean> {
    const supabase = createAdminSupabaseClient();

    const { data } = await supabase
      .from('idempotency_keys')
      .select('id')
      .eq('idempotency_key', `fedapay:evt:${eventId}`)
      .single();

    return !!data;
  }

  async markEventProcessed(eventId: string): Promise<void> {
    const supabase = createAdminSupabaseClient();

    await supabase.rpc('store_idempotency_response', {
      p_key: `fedapay:evt:${eventId}`,
      p_response_status: 200,
      p_response_body: { processed: true, provider: 'fedapay' },
    });
  }

  /**
   * Parse FedaPay webhook event into normalized shape.
   *
   * FedaPay payload shape:
   * FedaPay events expose `name` and an `entity` object (or JSON string).
   *
   * `type` is accepted for older stored event payloads.
   */
  static parseEvent(body: string): { id: string; type: string; data: Record<string, unknown> } | null {
    let raw: unknown;
    try {
      raw = JSON.parse(body);
    } catch {
      return null;
    }

    if (!isRecord(raw)) return null;
    const type = typeof raw.name === 'string' ? raw.name : raw.type;
    if (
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

  /**
   * Extract amount and an explicit ISO currency from FedaPay event data.
   */
  static extractAmountCurrency(data: Record<string, unknown>): { amount: number | null; currency: string | null } {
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
}
