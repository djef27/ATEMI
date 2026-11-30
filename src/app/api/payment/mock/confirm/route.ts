import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { rateLimitResponse } from '@/lib/api-rate-limit';
import {
  checkIdempotencyKey,
  generateRequestHash,
  storeIdempotencyResponse,
} from '@/lib/idempotency';
import { paymentInitiateSchema } from '@/lib/validations';
import { dispatchPaymentActions } from '@/lib/payment/dispatch';
import { getPaymentConfig, isLivePaymentEnvironment, validateServiceRoleKey } from '@/lib/payment/config';
import { getClientIp } from '@/lib/request';

export async function POST(request: NextRequest) {
  if (isLivePaymentEnvironment()) {
    return NextResponse.json({ success: false, error: 'Route indisponible' }, { status: 404 });
  }

  try {
    if (!getPaymentConfig().isMock) {
      return NextResponse.json(
        { success: false, error: 'Le mode simulation n’est pas actif' },
        { status: 409 }
      );
    }
    validateServiceRoleKey();

    const rateLimit = await checkRateLimit(
      `ip:${getClientIp(request)}`,
      RATE_LIMIT_CONFIGS.paymentConfirm
    );
    const rateLimited = rateLimitResponse(rateLimit);
    if (rateLimited) return rateLimited;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
    }
    const parsed = paymentInitiateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Données invalides' }, { status: 400 });
    }

    const { order_number, tracking_token } = parsed.data;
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
      .select('id, status, provider, payment_type')
      .eq('order_id', order.id)
      .eq('payment_type', 'full_payment')
      .single();

    if (paymentError?.code === 'PGRST116') {
      const legacy = await supabase
        .from('payments')
        .select('id, status, provider, payment_type')
        .eq('order_id', order.id)
        .eq('payment_type', 'deposit')
        .single();
      payment = legacy.data;
      paymentError = legacy.error;
    }

    if (paymentError || !payment) {
      return NextResponse.json({ success: false, error: 'Paiement introuvable' }, { status: 404 });
    }
    // PAY-002: a mock confirmation is only possible while the order is still
    // awaiting payment and the payment row is pending or retryable.
    if (
      payment.provider !== 'mock' ||
      order.status !== 'pending_payment' ||
      (payment.status !== 'pending' && payment.status !== 'failed')
    ) {
      return NextResponse.json(
        { success: false, error: 'Cette commande ne peut pas être simulée' },
        { status: 409 }
      );
    }

    const idempotencyKey = `pay:mock:${order.id}`;
    const idempotencyResult = await checkIdempotencyKey(
      idempotencyKey,
      {
        requesterType: 'customer',
        requesterId: order.id,
        requestMethod: 'POST',
        requestPath: '/api/payment/mock/confirm',
      },
      generateRequestHash(parsed.data)
    );
    if (idempotencyResult.error) {
      return NextResponse.json({ success: false, error: 'Erreur de vérification d’idempotence' }, { status: 500 });
    }
    if (!idempotencyResult.isNew) {
      return NextResponse.json(
        idempotencyResult.existingResponse || { success: false, error: 'Simulation déjà en cours' },
        { status: idempotencyResult.existingResponse ? 200 : 409 }
      );
    }

    const rpcName = payment.payment_type === 'full_payment'
      ? 'confirm_full_payment'
      : 'confirm_deposit_payment';
    const { data: rpcData, error: rpcError } = await supabase.rpc(rpcName, {
      p_payment_id: payment.id,
      p_transaction_reference: `MOCK-${order.order_number}`,
      p_payment_method: 'mobile_money',
    });
    if (rpcError) {
      console.error('[MOCK_PAYMENT_CONFIRMATION_FAILED]', rpcError.message);
      const response = { success: false, error: 'Impossible de confirmer la simulation' };
      await storeIdempotencyResponse(idempotencyKey, 500, response);
      return NextResponse.json(response, { status: 500 });
    }

    const response = {
      success: true,
      data: {
        already_processed: rpcData?.already_processed ?? false,
        order_id: rpcData?.order_id || order.id,
        order_number: rpcData?.order_number || order.order_number,
      },
    };
    await storeIdempotencyResponse(idempotencyKey, 200, response);
    dispatchPaymentActions(order.id, order.order_number).catch((error: unknown) => {
      console.error('[MOCK_PAYMENT_DISPATCH_FAILED]', {
        orderNumber: order.order_number,
        error: error instanceof Error ? error.message : String(error),
      });
    });

    return NextResponse.json(response);
  } catch (error: unknown) {
    console.error('[MOCK_PAYMENT_ERROR]', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Erreur interne du serveur' }, { status: 500 });
  }
}
