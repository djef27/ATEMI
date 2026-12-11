import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { rateLimitResponse } from '@/lib/api-rate-limit';
import {
  checkIdempotencyKey,
  generateRequestHash,
  releaseIdempotencyKey,
  storeIdempotencyResponse,
} from '@/lib/idempotency';
import { getClientIp } from '@/lib/request';
import { getPaymentConfig, validateServiceRoleKey } from '@/lib/payment/config';
import {
  extractSasPayWebhookEvent,
  SasPayPaymentProvider,
} from '@/lib/payment/providers/saspay';
import { reconcileSasPayWebhook } from '@/lib/payment/saspay-reconciliation';

export async function POST(request: NextRequest) {
  let reservedKey: string | null = null;
  let responseStored = false;

  try {
    validateServiceRoleKey();
    const config = getPaymentConfig();
    if (config.provider !== 'saspay' || config.isMock || !config.apiSecret || !config.webhookSecret) {
      return NextResponse.json(
        { success: false, error: 'Le webhook SasPay n’est pas configuré' },
        { status: 503 }
      );
    }

    const rateLimit = await checkRateLimit(
      getClientIp(request),
      RATE_LIMIT_CONFIGS.paymentWebhook
    );
    const limited = rateLimitResponse(rateLimit);
    if (limited) return limited;

    const body = await request.text();
    if (!body) {
      return NextResponse.json({ success: false, error: 'Body vide' }, { status: 400 });
    }
    const signature = request.headers.get('x-webhook-signature');
    const timestamp = request.headers.get('x-webhook-timestamp');
    const eventHeader = request.headers.get('x-webhook-event');
    const provider = new SasPayPaymentProvider(config);
    const verification = await provider.verifyWebhook(body, signature, timestamp);
    if (!verification.valid) {
      return NextResponse.json(
        { success: false, error: verification.error || 'Signature invalide' },
        { status: 401 }
      );
    }

    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      return NextResponse.json({ success: false, error: 'Événement malformé' }, { status: 400 });
    }
    const payloadEvent =
      typeof payload === 'object' && payload !== null && 'event' in payload &&
      typeof payload.event === 'string'
        ? payload.event
        : null;
    if (!payloadEvent || payloadEvent !== eventHeader) {
      return NextResponse.json({ success: false, error: 'Événement SasPay malformé' }, { status: 400 });
    }
    if (!['transaction.success', 'transaction.failed', 'transaction.cancelled'].includes(payloadEvent)) {
      return NextResponse.json({ success: true, message: 'Événement SasPay reçu' });
    }

    const event = extractSasPayWebhookEvent(body, eventHeader, timestamp);
    if (!event) {
      return NextResponse.json({ success: false, error: 'Événement SasPay malformé' }, { status: 400 });
    }

    const idempotencyKey = `pay:saspay:event:${event.id}`;
    const idempotencyResult = await checkIdempotencyKey(
      idempotencyKey,
      {
        requesterType: 'webhook',
        requesterId: 'saspay',
        requestMethod: 'POST',
        requestPath: '/api/payment/saspay/webhook',
      },
      generateRequestHash(body)
    );
    if (idempotencyResult.error === 'IDEMPOTENCY_KEY_CONFLICT') {
      return NextResponse.json(
        { success: false, error: 'Clé d’idempotence réutilisée avec un autre événement' },
        { status: 409 }
      );
    }
    if (idempotencyResult.error) {
      return NextResponse.json(
        { success: false, error: 'Idempotence du webhook temporairement indisponible' },
        { status: 503 }
      );
    }
    if (!idempotencyResult.isNew && idempotencyResult.existingResponse) {
      return NextResponse.json(idempotencyResult.existingResponse);
    }
    if (idempotencyResult.isNew) reservedKey = idempotencyKey;

    const storeResponse = async (status: number, responseBody: unknown) => {
      await storeIdempotencyResponse(idempotencyKey, status, responseBody);
      responseStored = true;
    };

    if (!['transaction.success', 'transaction.failed', 'transaction.cancelled'].includes(event.type)) {
      const responseBody = { success: true, message: 'Événement SasPay ignoré' };
      await storeResponse(200, responseBody);
      return NextResponse.json(responseBody);
    }

    const result = await reconcileSasPayWebhook(
      createAdminSupabaseClient(),
      String(event.data.id)
    );
    if (result.status === 'pending') {
      if (reservedKey && !responseStored) {
        await releaseIdempotencyKey(reservedKey);
        reservedKey = null;
      }
      return NextResponse.json(
        { success: false, error: 'La transaction est toujours en attente chez SasPay' },
        { status: 503 }
      );
    }

    const responseBody = { success: true, processed: true, status: result.status };
    await storeResponse(200, responseBody);
    return NextResponse.json(responseBody);
  } catch (error) {
    if (reservedKey && !responseStored) {
      await releaseIdempotencyKey(reservedKey);
    }
    console.error('[SASPAY_WEBHOOK_ERROR]', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { success: false, error: 'Traitement du webhook SasPay temporairement indisponible' },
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
