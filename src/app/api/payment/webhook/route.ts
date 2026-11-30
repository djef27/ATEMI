import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { rateLimitResponse } from '@/lib/api-rate-limit';
import {
  checkIdempotencyKey,
  generateRequestHash,
  getIdempotencyKey,
  releaseIdempotencyKey,
  storeIdempotencyResponse,
  IdempotencyContext,
} from '@/lib/idempotency';
import { PROVIDER_EVENT_MAP } from '@/lib/payment/types';
import { getPaymentProvider } from '@/lib/payment/providers';
import { getPaymentConfig, validateServiceRoleKey } from '@/lib/payment/config';
import { dispatchPaymentActions } from '@/lib/payment/dispatch';
import { getClientIp } from '@/lib/request';
import {
  parseEvent,
  extractTransactionId,
  extractFedaPayTransactionId,
  extractAmountCurrency,
  resolveFedaPayCurrency,
  extractPaymentMethod,
} from '@/lib/payment/webhook-events';
import {
  getFedaPayBaseUrl,
  getFedaPayTransaction,
} from '@/lib/payment/providers/fedapay-api';

/**
 * POST /api/payment/webhook
 *
 * Receives payment provider webhook events.
 * Uses the provider abstraction layer for signature verification and parsing.
 *
 * SECURITY CHAIN:
 *   1. Rate limiting (IP-based, generous for provider retries)
 *   2. Provider config check (reject mock/no-secret)
 *   3. Signature verification (via provider adapter)
 *   4. Event parsing (via provider adapter)
 *   5. Idempotency check (persistent DB)
 *   6. Event type mapping (PROVIDER_EVENT_MAP)
 *   7. Server-side payment retrieval (DB is truth)
 *   8. Amount + currency verification
 *   9. Order state verification
 *   10. Atomic SQL state change (confirm_deposit_payment RPC)
 *   11. Idempotency response storage
 *
 * PROVIDER CONFIGURATION REQUIRED:
 *   - Set PAYMENT_WEBHOOK_SECRET in .env.local
 *   - Set PAYMENT_PROVIDER (e.g., 'fedapay')
 */

interface IdempotencyReservationState {
  reservedKey: string | null;
  stored: boolean;
}

/**
 * PAY-014: release an event reservation when processing ends without a stored
 * response. Recoverable 4xx/5xx webhook answers must stay retryable.
 */
export async function POST(request: NextRequest) {
  const state: IdempotencyReservationState = { reservedKey: null, stored: false };

  try {
    const response = await handlePost(request, state);
    if (state.reservedKey && !state.stored && response.status >= 400) {
      await releaseIdempotencyKey(state.reservedKey);
      state.reservedKey = null;
    }
    return response;
  } catch (error: unknown) {
    if (state.reservedKey && !state.stored) {
      await releaseIdempotencyKey(state.reservedKey);
      state.reservedKey = null;
    }
    console.error('[WEBHOOK_ERROR]', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { success: false, error: 'Erreur interne du serveur' },
      { status: 500 }
    );
  }
}

async function handlePost(request: NextRequest, state: IdempotencyReservationState) {
  let idempotencyKey: string | null = null;

  try {
    console.info('[WEBHOOK_RECEIVED]', {
      method: request.method,
      contentType: request.headers.get('content-type'),
    });
    // ------------------------------------------------------------------
    // 0. Validate service role key (fail-fast in production)
    // ------------------------------------------------------------------

    validateServiceRoleKey();

    // ------------------------------------------------------------------
    // 1. Rate limiting (generous for provider retries)
    // ------------------------------------------------------------------

    const ip = getClientIp(request);
    const rl = await checkRateLimit(ip, RATE_LIMIT_CONFIGS.paymentWebhook);

    const rateLimited = rateLimitResponse(rl);
    if (rateLimited) return rateLimited;

    // ------------------------------------------------------------------
    // 2. Read raw body for signature verification
    // ------------------------------------------------------------------

    const body = await request.text();

    if (!body) {
      return NextResponse.json(
        { success: false, error: 'Body vide' },
        { status: 400 }
      );
    }

    // ------------------------------------------------------------------
    // 3. Provider configuration check
    // ------------------------------------------------------------------

    const config = getPaymentConfig();

    if (config.provider === 'kkiapay') {
      return NextResponse.json(
        { success: false, error: 'KKiaPay se confirme via /api/payment/kkiapay/verify' },
        { status: 501 }
      );
    }

    if (config.isMock || !config.webhookSecret) {
      return NextResponse.json(
        {
          success: false,
          error: 'Webhook FedaPay non configuré (PAYMENT_WEBHOOK_SECRET manquant)',
        },
        { status: 501 }
      );
    }

    // ------------------------------------------------------------------
    // 4. Get provider and verify signature
    // ------------------------------------------------------------------

    const provider = getPaymentProvider();

    // Extract signature from provider-specific headers
    const signature = request.headers.get('x-fedapay-signature');
    const verification = await provider.verifyWebhook(body, signature, null);

    if (!verification.valid) {
      console.warn('[WEBHOOK_SIGNATURE_INVALID]', {
        provider: config.provider,
        reason: verification.error || 'Signature invalide',
      });
      return NextResponse.json(
        { success: false, error: verification.error || 'Signature invalide' },
        { status: 401 }
      );
    }
    console.info('[WEBHOOK_SIGNATURE_VALID]', { provider: config.provider });

    // ------------------------------------------------------------------
    // 5. Parse event (provider-specific shape)
    // ------------------------------------------------------------------

    const parsed = parseEvent(body, config.provider);

    if (!parsed) {
      return NextResponse.json(
        { success: false, error: 'Événement malformé' },
        { status: 400 }
      );
    }

    const { id: eventId, type: eventType, data: eventData } = parsed;
    console.info('[WEBHOOK_EVENT_PARSED]', {
      eventId,
      eventType,
      provider: config.provider,
    });

    // ------------------------------------------------------------------
    // 6. Idempotency check (persistent DB)
    // Use event ID for proper per-event idempotency, not URL-based key
    // ------------------------------------------------------------------

    idempotencyKey = eventId
      ? `pay:evt:${eventId}:${eventType}`
      : getIdempotencyKey(request, 'pay:webhook', body);
    const requestHash = generateRequestHash(body);

    const idempotencyContext: IdempotencyContext = {
      requesterType: 'webhook',
      requesterId: config.provider,
      requestMethod: 'POST',
      requestPath: '/api/payment/webhook',
    };

    const idempotencyResult = await checkIdempotencyKey(idempotencyKey, idempotencyContext, requestHash);

    if (idempotencyResult.error === 'IDEMPOTENCY_KEY_CONFLICT') {
      return NextResponse.json(
        { success: false, error: 'Clé d\'idempotence réutilisée avec un payload différent' },
        { status: 409 }
      );
    }
    if (idempotencyResult.error) {
      console.error('[WEBHOOK_IDEMPOTENCY_CHECK_FAILED]', idempotencyResult.error);
      return NextResponse.json(
        { success: false, error: 'Vérification du webhook temporairement indisponible' },
        { status: 503 }
      );
    }

    if (!idempotencyResult.isNew && idempotencyResult.existingResponse) {
      return NextResponse.json(idempotencyResult.existingResponse);
    }

    // Only a freshly reserved key may be released; a replay belongs to the
    // original request and must never be deleted by a concurrent webhook.
    if (idempotencyResult.isNew) {
      state.reservedKey = idempotencyKey;
    }
    const storeResponse = async (status: number, body: unknown) => {
      await storeIdempotencyResponse(idempotencyKey!, status, body);
      state.stored = true;
    };

    // ------------------------------------------------------------------
    // 7. Map provider event type to internal action
    // ------------------------------------------------------------------

    let action: string | null = PROVIDER_EVENT_MAP[eventType];
    if (!action) {
      const response = { success: true, message: `Événement non géré: ${eventType}` };
      await storeResponse(200, response);
      return NextResponse.json(response);
    }

    // ------------------------------------------------------------------
    // 8. Extract provider transaction ID
    // ------------------------------------------------------------------

    const providerTransactionReference = extractTransactionId(eventData, config.provider);
    const eventTransactionId = extractFedaPayTransactionId(eventData);
    console.info('[WEBHOOK_TRANSACTION_FOUND]', {
      eventId,
      transactionReference: providerTransactionReference,
      providerTransactionId: eventTransactionId,
    });

    if (!providerTransactionReference && !eventTransactionId) {
      // Malformed event: never acknowledge it as processed.
      return NextResponse.json(
        { success: false, error: 'ID de transaction manquant dans l\'événement' },
        { status: 400 }
      );
    }

    // ------------------------------------------------------------------
    // 9. Retrieve payment from DB (server-side truth)
    // ------------------------------------------------------------------

    const supabase = createAdminSupabaseClient();

    let payment: {
      id: string;
      order_id: string;
      payment_type: string;
      amount: number;
      currency: string;
      status: string;
      transaction_reference: string | null;
      provider_transaction_id: string | null;
    } | null = null;
    let paymentError: { code?: string; message: string } | null = null;

    if (providerTransactionReference) {
      const lookup = await supabase
        .from('payments')
        .select('id, order_id, payment_type, amount, currency, status, transaction_reference, provider_transaction_id')
        .eq('provider', 'fedapay')
        .eq('transaction_reference', providerTransactionReference)
        .maybeSingle();
      payment = lookup.data;
      paymentError = lookup.error;
    }

    if (!payment && !paymentError && eventTransactionId) {
      const lookup = await supabase
        .from('payments')
        .select('id, order_id, payment_type, amount, currency, status, transaction_reference, provider_transaction_id')
        .eq('provider', 'fedapay')
        .eq('provider_transaction_id', eventTransactionId)
        .maybeSingle();
      payment = lookup.data;
      paymentError = lookup.error;
    }

    if (paymentError || !payment) {
      console.warn('[WEBHOOK_PAYMENT_NOT_READY]', {
        eventId,
        errorCode: paymentError?.code || null,
      });
      return NextResponse.json(
        { success: false, error: 'Paiement introuvable pour cette référence' },
        { status: 503 }
      );
    }

    console.info('[PAYMENT_STATUS]', {
      paymentId: payment.id,
      status: payment.status,
      providerTransactionId: eventTransactionId,
    });

    // ------------------------------------------------------------------
    // 10. Verify amount + currency from provider event
    // ------------------------------------------------------------------

    if (payment.payment_type !== 'full_payment' && payment.payment_type !== 'deposit') {
      console.error('[WEBHOOK_PAYMENT_TYPE_MISMATCH]', { eventId, paymentId: payment.id });
      return NextResponse.json(
        { success: false, error: 'Le type de paiement associé n’est pas pris en charge' },
        { status: 400 }
      );
    }

    const providerTransactionId = eventTransactionId || payment.provider_transaction_id;
    if (!providerTransactionId) {
      console.error('[WEBHOOK_TRANSACTION_ID_MISSING]', { eventId, paymentId: payment.id });
      return NextResponse.json(
        { success: false, error: 'Identifiant FedaPay manquant pour vérifier la transaction' },
        { status: 503 }
      );
    }

    let verifiedTransaction;
    try {
      verifiedTransaction = await getFedaPayTransaction(
        providerTransactionId,
        config.apiSecret,
        getFedaPayBaseUrl(config.apiSecret)
      );
    } catch (error) {
      console.error('[WEBHOOK_PROVIDER_VERIFICATION_FAILED]', {
        eventId,
        providerTransactionId,
        error: error instanceof Error ? error.message : String(error),
      });
      return NextResponse.json(
        { success: false, error: 'Vérification FedaPay temporairement indisponible' },
        { status: 503 }
      );
    }

    if (
      verifiedTransaction.id !== providerTransactionId ||
      (payment.provider_transaction_id && payment.provider_transaction_id !== verifiedTransaction.id) ||
      (payment.transaction_reference && payment.transaction_reference !== verifiedTransaction.reference) ||
      (providerTransactionReference && providerTransactionReference !== verifiedTransaction.reference)
    ) {
      console.error('[WEBHOOK_TRANSACTION_LINK_MISMATCH]', {
        eventId,
        paymentId: payment.id,
        providerTransactionId,
      });
      // Recoverable inconsistency: keep the event retryable and uncached.
      return NextResponse.json(
        { success: false, error: 'Transaction non associée au paiement attendu' },
        { status: 409 }
      );
    }

    const metadata = verifiedTransaction.customMetadata;
    if (
      metadata &&
      ((metadata.payment_id !== undefined && String(metadata.payment_id) !== payment.id) ||
        (metadata.order_id !== undefined && String(metadata.order_id) !== payment.order_id))
    ) {
      console.error('[WEBHOOK_TRANSACTION_METADATA_MISMATCH]', {
        eventId,
        paymentId: payment.id,
        providerTransactionId,
      });
      return NextResponse.json(
        { success: false, error: 'Métadonnées de transaction incohérentes' },
        { status: 409 }
      );
    }

    const { amount: eventAmount } = extractAmountCurrency(eventData, config.provider);
    const providerAmount = verifiedTransaction.amount;
    const providerCurrency = resolveFedaPayCurrency(
      eventData,
      verifiedTransaction,
      payment.currency
    );

    if (providerAmount === null || eventAmount === null) {
      console.error('[WEBHOOK_AMOUNT_MISSING]', { eventId, providerTransactionId });
      return NextResponse.json(
        { success: false, error: 'Montant manquant dans l\'événement du fournisseur' },
        { status: 400 }
      );
    }

    if (providerAmount !== payment.amount || eventAmount !== providerAmount) {
      console.error('[WEBHOOK_AMOUNT_MISMATCH]', {
        eventId,
        providerTransactionId,
        expectedAmount: payment.amount,
        receivedAmount: eventAmount,
        verifiedAmount: providerAmount,
      });
      return NextResponse.json(
        { success: false, error: 'Montant divergent entre fournisseur et système' },
        { status: 409 }
      );
    }

    if (!providerCurrency) {
      console.error('[WEBHOOK_CURRENCY_MISSING_OR_UNKNOWN]', { eventId, providerTransactionId });
      return NextResponse.json(
        { success: false, error: 'Devise manquante ou inconnue dans l’événement du fournisseur' },
        { status: 400 }
      );
    }

    if (providerCurrency !== payment.currency) {
      console.error('[WEBHOOK_CURRENCY_MISMATCH]', {
        eventId,
        providerTransactionId,
        expectedCurrency: payment.currency,
        receivedCurrency: providerCurrency,
      });
      return NextResponse.json(
        { success: false, error: 'Devise divergente entre fournisseur et système' },
        { status: 409 }
      );
    }

    const providerStatus = (verifiedTransaction.status || '').toLowerCase();
    const isVerifiedSuccess = action === 'payment_confirmed' && providerStatus === 'approved';
    const isVerifiedFailure = action === 'payment_failed' &&
      ((eventType === 'transaction.declined' && providerStatus === 'declined') ||
        (eventType === 'transaction.canceled' && ['canceled', 'cancelled'].includes(providerStatus)));
    if (!isVerifiedSuccess && !isVerifiedFailure) {
      console.warn('[WEBHOOK_PROVIDER_STATUS_MISMATCH]', {
        eventId,
        eventType,
        providerTransactionId,
        providerStatus,
      });
      return NextResponse.json(
        { success: false, error: 'Le statut de la transaction FedaPay ne confirme pas cet événement' },
        { status: 503 }
      );
    }

    // ------------------------------------------------------------------
    // 11. Verify order exists and is in correct state
    // ------------------------------------------------------------------

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, order_number, status, deposit_amount, total_amount, delivery_balance')
      .eq('id', payment.order_id)
      .single();

    if (orderError || !order) {
      console.error('[WEBHOOK_ORDER_LOOKUP_FAILED]', {
        paymentId: payment.id,
        errorCode: orderError?.code || null,
      });
      return NextResponse.json(
        { success: false, error: 'Commande temporairement indisponible' },
        { status: 503 }
      );
    }
    console.info('[ORDER_FOUND]', {
      orderId: order.id,
      orderNumber: order.order_number,
      status: order.status,
    });

    const { error: paymentUpdateError } = await supabase
      .from('payments')
      .update({
        provider_transaction_id: providerTransactionId,
        transaction_reference: verifiedTransaction.reference,
        webhook_received_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.id);
    if (paymentUpdateError) {
      console.error('[WEBHOOK_PAYMENT_METADATA_FAILED]', {
        paymentId: payment.id,
        error: paymentUpdateError.message,
      });
      return NextResponse.json(
        { success: false, error: 'Impossible d’enregistrer la transaction vérifiée' },
        { status: 500 }
      );
    }

    // ------------------------------------------------------------------
    // 12. Apply state change in atomic SQL transaction
    // ------------------------------------------------------------------

    let response: { success: boolean; message?: string; error?: string; already_processed?: boolean; data?: { already_processed: boolean; order_id?: string; order_number?: string; payment_status?: string; order_status?: string } };

    if (action === 'payment_confirmed') {
      if (payment.status === 'paid') {
        response = { success: true, already_processed: true, message: 'Paiement déjà confirmé' };
      } else {
        const rpcName = payment.payment_type === 'full_payment'
          ? 'confirm_full_payment'
          : 'confirm_deposit_payment';
        const { data: rpcData, error: rpcError } = await supabase.rpc(rpcName, {
          p_payment_id: payment.id,
          p_transaction_reference: verifiedTransaction.reference,
          p_payment_method: extractPaymentMethod(eventData, config.provider),
        });

        if (rpcError) {
          console.error('[WEBHOOK_CONFIRMATION_FAILED]', {
            paymentId: payment.id,
            orderId: order.id,
            transactionReference: verifiedTransaction.reference,
            error: rpcError.message,
          });
          return NextResponse.json(
            { success: false, error: 'Erreur lors de la confirmation du paiement' },
            { status: 503 }
          );
        } else {
          await supabase
            .from('payments')
            .update({
              provider_transaction_id: providerTransactionId,
              verified_at: new Date().toISOString(),
              failure_reason: null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', payment.id);
          response = {
            success: true,
            data: {
              already_processed: rpcData?.already_processed ?? false,
              order_id: rpcData?.order_id,
              order_number: rpcData?.order_number,
              payment_status: rpcData?.payment_status,
              order_status: rpcData?.order_status,
            },
          };

          console.info('[PAYMENT_CONFIRMED]', {
            orderId: order.id,
            orderNumber: order.order_number,
            transactionReference: providerTransactionId,
          });
          console.info('[ORDER_UPDATED_PAID]', {
            orderId: order.id,
            orderNumber: order.order_number,
            status: rpcData?.order_status,
          });

          if (rpcData?.already_processed !== true) {
            // Dispatch only for the request that performed the state transition.
            console.info('[POST_PAYMENT_AUTOMATIONS_STARTED]', {
              orderId: order.id,
              orderNumber: order.order_number,
            });
            dispatchPaymentActions(order.id, order.order_number).catch((error: unknown) => {
              console.error('[POST_PAYMENT_AUTOMATIONS_FAILED]', {
                orderId: order.id,
                orderNumber: order.order_number,
                error: error instanceof Error ? error.message : String(error),
              });
            });
          }
        }
      }
    } else if (action === 'payment_failed') {
      if (payment.status === 'pending') {
        const { error: failureUpdateError } = await supabase
          .from('payments')
          .update({
            status: 'failed',
            failure_reason: 'Transaction refusée par FedaPay',
            updated_at: new Date().toISOString(),
          })
          .eq('id', payment.id)
          .eq('status', 'pending');
        if (failureUpdateError) {
          console.error('[WEBHOOK_FAILURE_UPDATE_FAILED]', {
            paymentId: payment.id,
            error: failureUpdateError.message,
          });
          return NextResponse.json(
            { success: false, error: 'Impossible d’enregistrer le refus du paiement' },
            { status: 503 }
          );
        }
      }
      response = { success: true, message: 'Paiement marqué comme échoué' };
    } else if (action === 'payment_refunded') {
      // A refund transition must never be triggered by a mere notification.
      // It requires a provider-verified API result, which none of the current
      // adapters expose. Refuse the transition and require manual reconciliation.
      console.warn('[WEBHOOK_REFUND_REQUIRES_RECONCILIATION]', {
        orderNumber: order.order_number,
        transactionReference: providerTransactionId,
      });
      const { error: refundNoteError } = await supabase
        .from('payments')
        .update({
          failure_reason: 'Remboursement FedaPay à rapprocher manuellement',
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id);
      if (refundNoteError) {
        console.error('[WEBHOOK_REFUND_NOTE_FAILED]', {
          paymentId: payment.id,
          error: refundNoteError.message,
        });
        return NextResponse.json(
          { success: false, error: 'Impossible d’enregistrer le rapprochement du remboursement' },
          { status: 503 }
        );
      }
      response = {
        success: true,
        message: 'Remboursement reçu et signalé pour rapprochement manuel',
      };
    } else {
      response = { success: true, message: `Action ${action} reçue` };
    }

    // ------------------------------------------------------------------
    // 13. Store idempotency response
    // ------------------------------------------------------------------

    await storeResponse(200, response);

    // ------------------------------------------------------------------
    // 14. Respond to provider
    // ------------------------------------------------------------------

    return NextResponse.json(response);
  } catch (error: unknown) {
    // The exported wrapper owns cleanup and error reporting.
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Provider-specific helpers — moved to src/lib/payment/webhook-events.ts
// ---------------------------------------------------------------------------

// Reject non-POST methods
export async function GET() {
  return NextResponse.json(
    { success: false, error: 'Méthode non autorisée' },
    { status: 405 }
  );
}
