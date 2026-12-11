import { createHmac, timingSafeEqual } from 'crypto';
import type {
  PaymentConfirmation,
  PaymentProvider,
  WebhookVerificationResult,
} from '../types';
import type { PaymentConfig } from '../config';

const WEBHOOK_TOLERANCE_SECONDS = 300;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type JsonRecord = Record<string, unknown>;

export interface SasPayCheckoutSession {
  id: string;
  checkoutUrl: string;
  status: string;
}

export interface SasPayCheckoutStatus {
  id: string;
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED';
  transactionId: string | null;
  transactionStatus: string | null;
  transactionReference: string | null;
}

export class SasPayApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null = null
  ) {
    super(message);
    this.name = 'SasPayApiError';
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unwrapResponse(value: unknown): JsonRecord {
  if (!isRecord(value)) {
    throw new SasPayApiError('SasPay returned an invalid response', 502);
  }
  if (value.success === false) {
    const error = value.error;
    const code = isRecord(error) && typeof error.code === 'string' ? error.code : null;
    throw new SasPayApiError('SasPay rejected the request', 502, code);
  }
  if (value.success === true && isRecord(value.data)) return value.data;
  return value;
}

function parseAmount(value: unknown): number {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new SasPayApiError('SasPay returned an invalid payment amount', 502);
  }
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new SasPayApiError('SasPay returned an invalid XOF amount', 502);
  }
  return amount;
}

function parseCheckoutUrl(value: unknown, sandbox: boolean): string {
  if (typeof value !== 'string') {
    throw new SasPayApiError('SasPay returned an invalid checkout URL', 502);
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new SasPayApiError('SasPay returned an invalid checkout URL', 502);
  }
  const expectedHost = sandbox ? 'sandbox-checkout.saspay.me' : 'pay.saspay.me';
  if (
    url.protocol !== 'https:' ||
    url.hostname !== expectedHost ||
    url.port ||
    url.username ||
    url.password ||
    !url.pathname.startsWith('/checkout/')
  ) {
    throw new SasPayApiError('SasPay returned an untrusted checkout URL', 502);
  }
  return url.toString();
}

export class SasPayPaymentProvider implements PaymentProvider {
  readonly name = 'saspay';

  constructor(private readonly config: Pick<
    PaymentConfig,
    'apiSecret' | 'apiBaseUrl' | 'webhookSecret' | 'sandbox'
  >) {}

  async createCheckoutSession(input: {
    amount: number;
    country: string;
    customerEmail: string;
    customerName: string;
    customerPhone: string;
    description: string;
    returnUrl: string;
    paymentId: string;
    orderId: string;
  }): Promise<SasPayCheckoutSession> {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
      throw new Error('SasPay checkout requires a positive integer XOF amount');
    }
    if (input.country !== 'BJ') {
      throw new Error('SasPay checkout is currently restricted to Benin (BJ)');
    }

    const data = await this.request('/checkout-sessions/', {
      method: 'POST',
      body: JSON.stringify({
        amount: input.amount.toFixed(2),
        currency: 'XOF',
        country: input.country,
        description: input.description,
        customer_email: input.customerEmail,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        return_url: input.returnUrl,
        metadata: {
          payment_id: input.paymentId,
          order_id: input.orderId,
        },
      }),
    });

    if (typeof data.id !== 'string' || !UUID_PATTERN.test(data.id)) {
      throw new SasPayApiError('SasPay returned an invalid checkout session ID', 502);
    }
    if (typeof data.status !== 'string' || data.status.toUpperCase() !== 'PENDING') {
      throw new SasPayApiError('SasPay returned an unexpected checkout session status', 502);
    }

    return {
      id: data.id,
      checkoutUrl: parseCheckoutUrl(data.checkout_url, this.config.sandbox),
      status: data.status.toUpperCase(),
    };
  }

  async getCheckoutStatus(sessionId: string): Promise<SasPayCheckoutStatus> {
    if (!UUID_PATTERN.test(sessionId)) {
      throw new Error('Invalid SasPay checkout session ID');
    }
    const data = await this.request(`/checkout-sessions/${encodeURIComponent(sessionId)}/status/`);
    const status = typeof data.status === 'string' ? data.status.toUpperCase() : '';
    if (!['PENDING', 'PAID', 'EXPIRED', 'CANCELLED'].includes(status)) {
      throw new SasPayApiError('SasPay returned an unknown checkout session status', 502);
    }
    if (typeof data.id !== 'string' || data.id !== sessionId) {
      throw new SasPayApiError('SasPay returned a different checkout session ID', 502);
    }
    return {
      id: data.id,
      status: status as SasPayCheckoutStatus['status'],
      transactionId: typeof data.transaction_id === 'string' ? data.transaction_id : null,
      transactionStatus: typeof data.transaction_status === 'string'
        ? data.transaction_status.toUpperCase()
        : null,
      transactionReference: typeof data.transaction_reference === 'string'
        ? data.transaction_reference
        : null,
    };
  }

  async verifyWebhook(
    payload: string,
    signature: string | null,
    timestamp: string | null
  ): Promise<WebhookVerificationResult> {
    if (!signature || !timestamp || !this.config.webhookSecret || !/^\d+$/.test(timestamp)) {
      return { valid: false, event: null, error: 'Signature ou horodatage SasPay manquant' };
    }
    const timestampSeconds = Number(timestamp);
    if (!Number.isSafeInteger(timestampSeconds) ||
      Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > WEBHOOK_TOLERANCE_SECONDS) {
      return { valid: false, event: null, error: 'Horodatage SasPay hors tolérance' };
    }
    if (!/^[0-9a-f]{64}$/i.test(signature)) {
      return { valid: false, event: null, error: 'Signature SasPay invalide' };
    }

    const expected = createHmac('sha256', this.config.webhookSecret)
      .update(`${timestamp}.${payload}`, 'utf8')
      .digest();
    const actual = Buffer.from(signature, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return { valid: false, event: null, error: 'Signature SasPay invalide' };
    }
    return { valid: true, event: null };
  }

  async getPaymentStatus(providerTransactionId: string): Promise<PaymentConfirmation> {
    if (!UUID_PATTERN.test(providerTransactionId)) {
      throw new Error('Invalid SasPay payment ID');
    }
    const data = await this.request(
      `/payments/${encodeURIComponent(providerTransactionId)}/verify/`
    );
    if (data.id !== providerTransactionId) {
      throw new SasPayApiError('SasPay verified a different payment ID', 502);
    }
    const currency = typeof data.currency === 'string' ? data.currency.toUpperCase() : '';
    if (currency !== 'XOF') {
      throw new SasPayApiError('SasPay returned an unsupported currency', 502);
    }
    if (data.flow_direction !== 'INBOUND' || data.transaction_type !== 'PAIEMENT') {
      throw new SasPayApiError('SasPay verification is not an inbound customer payment', 502);
    }
    const rawStatus = typeof data.status === 'string' ? data.status.toUpperCase() : '';
    const status = rawStatus === 'SUCCESS'
      ? 'succeeded'
      : rawStatus === 'FAILED' || rawStatus === 'CANCELLED'
        ? 'failed'
        : rawStatus === 'PENDING'
          ? 'pending'
          : null;
    if (!status) {
      throw new SasPayApiError('SasPay returned an unknown payment status', 502);
    }
    const description = typeof data.description === 'string' ? data.description : '';
    const reference = typeof data.reference === 'string' ? data.reference : '';
    if (!reference || !description) {
      throw new SasPayApiError('SasPay verification response is missing correlation fields', 502);
    }

    return {
      providerTransactionId,
      amount: parseAmount(data.requested_amount),
      currency,
      status,
      paidAt: typeof data.updated_at === 'string' && status === 'succeeded' ? data.updated_at : null,
      metadata: {
        description,
        reference,
        flowDirection: typeof data.flow_direction === 'string' ? data.flow_direction : '',
        transactionType: typeof data.transaction_type === 'string' ? data.transaction_type : '',
        merchant: typeof data.merchant === 'string' ? data.merchant : '',
        networkCode: typeof data.network === 'string' ? data.network : '',
      },
    };
  }

  async isEventProcessed(): Promise<boolean> {
    return false;
  }

  async markEventProcessed(): Promise<void> {
    // The webhook route uses the shared persistent idempotency store.
  }

  private async request(path: string, init: RequestInit = {}): Promise<JsonRecord> {
    if (!this.config.apiSecret) {
      throw new Error('SASPAY API key is not configured');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response: Response;
    let payload: unknown;
    try {
      response = await fetch(`${this.config.apiBaseUrl}${path}`, {
        ...init,
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${this.config.apiSecret}`,
          'Content-Type': 'application/json',
          ...(init.headers || {}),
        },
      });
      try {
        payload = await response.json();
      } catch {
        throw new SasPayApiError('SasPay returned a non-JSON response', response.status || 502);
      }
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const error = isRecord(payload) ? payload.error : null;
      const code = isRecord(error) && typeof error.code === 'string' ? error.code : null;
      throw new SasPayApiError('SasPay request failed', response.status, code);
    }
    return unwrapResponse(payload);
  }
}

export function extractSasPayWebhookEvent(
  body: string,
  headerEvent: string | null,
  timestamp: string | null
): { id: string; type: string; data: JsonRecord; created: number } | null {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isRecord(payload) || !isRecord(payload.data) ||
    typeof payload.event !== 'string' || payload.event !== headerEvent ||
    !timestamp || !/^\d+$/.test(timestamp)) {
    return null;
  }
  const transactionId = payload.data.id;
  if (typeof transactionId !== 'string' || !UUID_PATTERN.test(transactionId)) {
    return null;
  }
  return {
    id: `${transactionId}:${payload.event}`,
    type: payload.event,
    data: payload.data,
    created: Number(timestamp),
  };
}
