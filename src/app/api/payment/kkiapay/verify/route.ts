import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { rateLimitResponse } from '@/lib/api-rate-limit';
import {
  checkIdempotencyKey,
  generateRequestHash,
  storeIdempotencyResponse,
} from '@/lib/idempotency';
import { kkiapayVerifySchema } from '@/lib/validations';
import { dispatchPaymentActions } from '@/lib/payment/dispatch';
import { validateServiceRoleKey } from '@/lib/payment/config';
import { getKkiaPayPaymentProviderForVerification, getPaymentProvider } from '@/lib/payment/providers';
import type { PaymentProvider } from '@/lib/payment/types';
import { getClientIp } from '@/lib/request';

/**
 * Build a KKiaPay provider for historical transaction verification.
 * Prefer the dedicated historical verification provider (independent of the
 * currently active payment provider); fall back to the active payment provider.
 */
function kkiapayVerificationProvider(): PaymentProvider {
  const historical = getKkiaPayPaymentProviderForVerification as
    | (() => PaymentProvider)
    | undefined;
  if (typeof historical === 'function') return historical();
  const legacy = getPaymentProvider as (() => PaymentProvider) | undefined;
  if (typeof legacy === 'function') return legacy();
  throw new Error('[PAYMENT] Aucun fournisseur KKiaPay disponible pour la vérification.');
}

export async function POST(request: NextRequest) {
  try {
    validateServiceRoleKey();

    const ip = getClientIp(request);
    const rateLimit = await checkRateLimit(`ip:${ip}`, RATE_LIMIT_CONFIGS.paymentConfirm);
    const rateLimited = rateLimitResponse(rateLimit);
    if (rateLimited) return rateLimited;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
    }

    const parsed = kkiapayVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Données invalides' },
        { status: 400 }
      );
    }

    const { order_number, tracking_token, transaction_id } = parsed.data;
    const supabase = createAdminSupabaseClient();
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, order_number, status')
      .eq('order_number', order_number.trim())
      .eq('tracking_token', tracking_token)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { success: false, error: 'Commande introuvable ou lien invalide' },
        { status: 404 }
      );
    }

    let { data: payment, error: paymentError } = await supabase
      .from('payments')
      .select('id, order_id, amount, currency, status, payment_type, provider')
      .eq('order_id', order.id)
      .eq('payment_type', 'full_payment')
      .single();

    if (paymentError?.code === 'PGRST116') {
      const legacy = await supabase
        .from('payments')
        .select('id, order_id, amount, currency, status, payment_type, provider')
        .eq('order_id', order.id)
        .eq('payment_type', 'deposit')
        .single();
      payment = legacy.data;
      paymentError = legacy.error;
    }

    if (paymentError || !payment) {
      return NextResponse.json({ success: false, error: 'Paiement introuvable' }, { status: 404 });
    }

    // PAY-002: verification is only allowed for an order still awaiting
    // payment and a payment row that is pending or retryable after a failure.
    if (
      order.status !== 'pending_payment' ||
      (payment.status !== 'pending' && payment.status !== 'failed')
    ) {
      return NextResponse.json(
        { success: false, error: 'Cette commande ne peut plus être payée' },
        { status: 409 }
      );
    }

    if (payment.provider !== 'kkiapay') {
      return NextResponse.json(
        { success: false, error: 'Cette commande n’a pas été initialisée avec KKiaPay' },
        { status: 409 }
      );
    }

    const verification = await kkiapayVerificationProvider().getPaymentStatus(transaction_id);
    if (verification.status === 'failed') {
      const { error: failureUpdateError } = await supabase
        .from('payments')
        .update({
          status: 'failed',
          failure_reason: 'Transaction refusée par KKiaPay',
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id)
        .neq('status', 'paid');
      if (failureUpdateError) {
        console.error('[KKIAPAY_FAILURE_UPDATE_FAILED]', failureUpdateError.message);
        return NextResponse.json(
          { success: false, error: 'Impossible d’enregistrer le refus du paiement' },
          { status: 503 }
        );
      }
      return NextResponse.json({ success: false, error: 'Le paiement KKiaPay a échoué' }, { status: 402 });
    }

    if (verification.status !== 'succeeded') {
      return NextResponse.json(
        { success: true, pending: true, message: 'Paiement en attente de confirmation par KKiaPay' },
        { status: 202 }
      );
    }

    // Verify the amount and currency BEFORE persisting the transaction id.
    // Persisting provider_transaction_id first would poison the unique index
    // (provider, provider_transaction_id) for a later legitimate confirmation.
    if (verification.amount !== payment.amount || payment.currency !== 'XOF') {
      console.error('[KKIAPAY_AMOUNT_MISMATCH]', {
        orderNumber: order.order_number,
        expectedAmount: payment.amount,
        verifiedAmount: verification.amount,
        currency: payment.currency,
      });
      return NextResponse.json(
        { success: false, error: 'Le montant vérifié ne correspond pas à la commande' },
        { status: 400 }
      );
    }

    // PAY-001: the official KKiaPay SDK only exposes verify(transactionId) and
    // refund(transactionId); it does not document any order_id/payment_id in
    // the transaction response. We therefore cannot assert provider-side
    // order ownership. Instead, claim the transaction atomically: the
    // conditional update only succeeds for the row that still has no provider
    // transaction id. The (provider, provider_transaction_id) unique index is
    // the final arbiter if a concurrent request wins the race.
    const { data: claimedPayment, error: claimError } = await supabase
      .from('payments')
      .update({
        provider_transaction_id: transaction_id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.id)
      .is('provider_transaction_id', null)
      .select('id')
      .maybeSingle();

    if (claimError?.code === '23505') {
      return NextResponse.json(
        { success: false, error: 'Cette transaction est déjà liée à une autre commande' },
        { status: 409 }
      );
    }
    if (claimError) {
      console.error('[KKIAPAY_TRANSACTION_SAVE_FAILED]', claimError.message);
      return NextResponse.json(
        { success: false, error: 'Impossible d’enregistrer la transaction vérifiée' },
        { status: 500 }
      );
    }
    if (!claimedPayment) {
      // The row may already carry this exact transaction id (legitimate
      // retry), or another payment may have claimed it concurrently.
      const { data: transactionOwner, error: ownerError } = await supabase
        .from('payments')
        .select('id')
        .eq('provider', 'kkiapay')
        .eq('provider_transaction_id', transaction_id)
        .maybeSingle();
      if (ownerError) {
        console.error('[KKIAPAY_TRANSACTION_LOOKUP_FAILED]', ownerError.message);
        return NextResponse.json({ success: false, error: 'Impossible de vérifier cette transaction' }, { status: 500 });
      }
      if (!transactionOwner || transactionOwner.id !== payment.id) {
        return NextResponse.json(
          { success: false, error: 'Cette transaction est déjà liée à une autre commande' },
          { status: 409 }
        );
      }
    }

    const idempotencyKey = `pay:kkiapay:${transaction_id}`;
    const idempotencyResult = await checkIdempotencyKey(
      idempotencyKey,
      {
        requesterType: 'customer',
        requesterId: order.id,
        requestMethod: 'POST',
        requestPath: '/api/payment/kkiapay/verify',
      },
      generateRequestHash(parsed.data)
    );

    if (idempotencyResult.error === 'IDEMPOTENCY_KEY_CONFLICT') {
      return NextResponse.json(
        { success: false, error: 'Cette transaction est déjà associée à une autre demande' },
        { status: 409 }
      );
    }
    if (idempotencyResult.error) {
      console.error('[KKIAPAY_IDEMPOTENCY_CHECK_FAILED]', idempotencyResult.error);
      return NextResponse.json({ success: false, error: 'Vérification de paiement impossible' }, { status: 500 });
    }
    if (!idempotencyResult.isNew) {
      if (idempotencyResult.existingResponse) {
        return NextResponse.json(idempotencyResult.existingResponse);
      }
    }

    const rpcName = payment.payment_type === 'full_payment'
      ? 'confirm_full_payment'
      : 'confirm_deposit_payment';
    const { data: rpcData, error: rpcError } = await supabase.rpc(rpcName, {
      p_payment_id: payment.id,
      p_transaction_reference: transaction_id,
      p_payment_method: 'mobile_money',
    });

    if (rpcError) {
      console.error('[KKIAPAY_CONFIRMATION_FAILED]', {
        orderNumber: order.order_number,
        transactionId: transaction_id,
        error: rpcError.message,
      });
      const response = { success: false, error: 'Erreur lors de la confirmation du paiement' };
      return NextResponse.json(response, { status: 500 });
    }

    const response = {
      success: true,
      data: {
        already_processed: rpcData?.already_processed ?? false,
        order_id: rpcData?.order_id || order.id,
        order_number: rpcData?.order_number || order.order_number,
        payment_status: rpcData?.payment_status,
        order_status: rpcData?.order_status,
      },
    };
    await storeIdempotencyResponse(idempotencyKey, 200, response);

    if (rpcData?.already_processed !== true) {
      dispatchPaymentActions(order.id, order.order_number).catch((error: unknown) => {
        console.error('[KKIAPAY_POST_PAYMENT_DISPATCH_FAILED]', {
          orderNumber: order.order_number,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }

    return NextResponse.json(response);
  } catch (error: unknown) {
    console.error('[KKIAPAY_VERIFY_ERROR]', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Erreur interne du serveur' }, { status: 500 });
  }
}
