import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { rateLimitResponse } from '@/lib/api-rate-limit';
import { getClientIp } from '@/lib/request';
import { reconcileSasPayCheckout } from '@/lib/payment/saspay-reconciliation';

export async function POST(request: NextRequest) {
  try {
    const limited = rateLimitResponse(
      await checkRateLimit(getClientIp(request), RATE_LIMIT_CONFIGS.paymentInitiate)
    );
    if (limited) return limited;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
    }
    if (
      typeof body !== 'object' ||
      body === null ||
      !('order_number' in body) ||
      typeof body.order_number !== 'string' ||
      body.order_number.trim().length < 3 ||
      body.order_number.trim().length > 100 ||
      !('tracking_token' in body) ||
      typeof body.tracking_token !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.tracking_token)
    ) {
      return NextResponse.json({ success: false, error: 'Données invalides' }, { status: 400 });
    }

    const supabase = createAdminSupabaseClient();
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id')
      .eq('order_number', body.order_number.trim())
      .eq('tracking_token', body.tracking_token)
      .maybeSingle();
    if (orderError || !order) {
      return NextResponse.json(
        { success: false, error: 'Commande introuvable' },
        { status: orderError ? 503 : 404 }
      );
    }

    let { data: payment, error: paymentError } = await supabase
      .from('payments')
      .select('id, provider')
      .eq('order_id', order.id)
      .eq('payment_type', 'full_payment')
      .maybeSingle();
    if (!payment && !paymentError) {
      const legacy = await supabase
        .from('payments')
        .select('id, provider')
        .eq('order_id', order.id)
        .eq('payment_type', 'deposit')
        .maybeSingle();
      payment = legacy.data;
      paymentError = legacy.error;
    }
    if (paymentError || !payment) {
      return NextResponse.json(
        { success: false, error: 'Paiement introuvable' },
        { status: paymentError ? 503 : 404 }
      );
    }
    if (payment.provider !== 'saspay') {
      return NextResponse.json({ success: true, provider: 'other', status: 'pending' });
    }

    const result = await reconcileSasPayCheckout(supabase, payment.id);
    return NextResponse.json(
      { success: true, provider: 'saspay', status: result.status },
      { status: result.status === 'pending' ? 202 : 200 }
    );
  } catch (error) {
    console.error('[SASPAY_STATUS_VERIFY_FAILED]', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { success: false, error: 'Vérification SasPay temporairement indisponible' },
      { status: 503 }
    );
  }
}

export async function GET() {
  return NextResponse.json(
    { success: false, error: 'Méthode non autorisée' },
    { status: 405 }
  );
}
