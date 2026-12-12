import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { paymentInitiateSchema } from '@/lib/validations';
import { getPaymentConfig } from '@/lib/payment/config';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { rateLimitResponse } from '@/lib/api-rate-limit';
import {
  createFedaPayPaymentUrl,
  createFedaPayTransaction,
  getFedaPayBaseUrl,
  getFedaPayTransaction,
  normalizeFedaPayPhone,
} from '@/lib/payment/providers/fedapay-api';
import { getPaymentMethods } from '@/lib/payment/countries';
import { SasPayPaymentProvider } from '@/lib/payment/providers/saspay';
import { getClientIp } from '@/lib/request';
import {
  checkIdempotencyKey,
  generateRequestHash,
  getIdempotencyKey,
  releaseIdempotencyKey,
  storeIdempotencyResponse,
} from '@/lib/idempotency';

/**
 * POST /api/payment/initiate
 *
 * Client/guest-facing endpoint. Verifies order via order_number + tracking_token
 * (same pattern as get_order_tracking / get_order_receipt), then creates a real
 * payment transaction on the configured provider and returns its hosted
 * payment_url. Only providers and countries exposed by the public checkout are
 * accepted here; legacy provider verification remains on its dedicated route.
 *
 * Reuses an existing payment_url only after verifying that its FedaPay
 * transaction is still pending.
 */

interface IdempotencyReservationState {
  reservedKey: string | null;
  stored: boolean;
}

/**
 * PAY-014: the idempotency key is reserved before the provider call. If the
 * handler exits without a stored response, release the reservation so an
 * identical retry is not blocked for 24 hours by a transient failure.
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
    console.error('[PAYMENT_INITIATE_ERROR]', error instanceof Error ? error.message : String(error));
    return NextResponse.json({ success: false, error: 'Erreur interne du serveur' }, { status: 500 });
  }
}

async function handlePost(request: NextRequest, state: IdempotencyReservationState) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`ip:${ip}`, RATE_LIMIT_CONFIGS.paymentInitiate);
    const rateLimited = rateLimitResponse(rl);
    if (rateLimited) return rateLimited;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
    }

    const parsed = paymentInitiateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Requete invalide' }, { status: 400 });
    }

    const { order_number, tracking_token, country, payment_method } = parsed.data;
    const countryConfig = country ? getPaymentMethods(country) : null;
    if (!countryConfig) {
      return NextResponse.json(
        { success: false, error: 'Pays non pris en charge pour le paiement' },
        { status: 400 }
      );
    }
    const methodIsEnabled = !payment_method || countryConfig.paymentMethods.some(
      (method) => method.id === payment_method
    );
    if (!methodIsEnabled) {
      return NextResponse.json(
        { success: false, error: 'Moyen de paiement non disponible pour ce pays' },
        { status: 400 }
      );
    }
    const supabase = createAdminSupabaseClient();

    // The checkout page keeps one idempotency key for each payment-initiation
    // attempt, so repeated submissions from that attempt cannot create two
    // provider transactions.
    const idempotencyKey = getIdempotencyKey(request, 'pay:initiate', parsed.data);
    const idempotencyResult = await checkIdempotencyKey(
      idempotencyKey,
      {
        requesterType: 'customer',
        requesterId: order_number.trim(),
        requestMethod: 'POST',
        requestPath: '/api/payment/initiate',
      },
      generateRequestHash(parsed.data)
    );

    if (idempotencyResult.error === 'IDEMPOTENCY_KEY_CONFLICT') {
      return NextResponse.json(
        { success: false, error: 'Requete invalide' },
        { status: 409 }
      );
    }
    if (idempotencyResult.error) {
      console.error('[PAYMENT_INITIATE_IDEMPOTENCY_ERROR]', idempotencyResult.error);
      return NextResponse.json(
        { success: false, error: 'Le service de paiement est temporairement indisponible' },
        { status: 503 }
      );
    }
    if (!idempotencyResult.isNew && !idempotencyResult.existingResponse) {
      return NextResponse.json(
        { success: false, error: 'Une tentative de paiement est déjà en cours. Réessayez dans quelques secondes.' },
        { status: 409 }
      );
    }
    // API-002: replay the persisted response immediately. Continuing here
    // would create a second provider transaction and could overwrite the
    // stored transaction references.
    if (!idempotencyResult.isNew && idempotencyResult.existingResponse != null) {
      return NextResponse.json(
        idempotencyResult.existingResponse,
        { status: idempotencyResult.existingStatus ?? 200 }
      );
    }
    // Only a request that actually reserved a new key may release it. A replay
    // or a key owned by another in-flight request must remain untouched.
    state.reservedKey = idempotencyKey;

    const storeResponse = async (status: number, body: unknown) => {
      await storeIdempotencyResponse(idempotencyKey, status, body);
      state.stored = true;
    };

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, order_number, customer_name, customer_phone, customer_email, status')
      .eq('order_number', order_number.trim())
      .eq('tracking_token', tracking_token)
      .single();

    if (orderError && orderError.code !== 'PGRST116') {
      console.error('[PAYMENT_INITIATE] order query error:', orderError.code, orderError.message);
      return NextResponse.json({ success: false, error: 'Erreur lors de la recuperation de la commande' }, { status: 500 });
    }
    if (orderError || !order) {
      return NextResponse.json({ success: false, error: 'Commande introuvable ou lien invalide' }, { status: 404 });
    }

    let { data: payment, error: paymentError } = await supabase
      .from('payments')
      .select('id, amount, currency, status, payment_url, transaction_reference, provider, provider_transaction_id')
      .eq('order_id', order.id)
      .eq('payment_type', 'full_payment')
      .single();

    if (paymentError?.code === 'PGRST116') {
      const legacy = await supabase
        .from('payments')
        .select('id, amount, currency, status, payment_url, transaction_reference, provider, provider_transaction_id')
        .eq('order_id', order.id)
        .eq('payment_type', 'deposit')
        .single();
      payment = legacy.data;
      paymentError = legacy.error;
    }

    if (paymentError && paymentError.code !== 'PGRST116') {
      console.error('[PAYMENT_INITIATE] payment query error:', paymentError.code, paymentError.message);
      return NextResponse.json({ success: false, error: 'Erreur lors de la recuperation du paiement' }, { status: 500 });
    }
    if (paymentError || !payment) {
      return NextResponse.json({ success: false, error: 'Paiement introuvable' }, { status: 404 });
    }

    // PAY-002: only an order awaiting payment with a retryable payment row may
    // start a provider transaction. Every other state is refused before any
    // provider call, including already-paid and manually confirmed orders.
    if (order.status !== 'pending_payment') {
      return NextResponse.json(
        { success: false, error: 'Cette commande ne peut plus etre payee' },
        { status: 409 }
      );
    }
    if (payment.status !== 'pending' && payment.status !== 'failed') {
      return NextResponse.json(
        { success: false, error: 'Ce paiement ne peut plus être initié' },
        { status: 409 }
      );
    }

    const config = getPaymentConfig();

    if (
      payment.provider !== config.provider &&
      (payment.transaction_reference || payment.provider_transaction_id || payment.payment_url)
    ) {
      return NextResponse.json(
        { success: false, error: 'Un paiement a déjà été démarré avec un autre fournisseur' },
        { status: 409 }
      );
    }

    if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Le montant payé doit être un montant entier positif en XOF' },
        { status: 422 }
      );
    }
    if (payment.currency !== 'XOF') {
      return NextResponse.json(
        { success: false, error: 'La devise de cette commande n’est pas prise en charge par le fournisseur de paiement' },
        { status: 422 }
      );
    }

    if (config.provider === 'saspay') {
      if (country?.toUpperCase() !== 'BJ') {
        return NextResponse.json(
          { success: false, error: 'SasPay n’est pris en charge que pour le Bénin' },
          { status: 422 }
        );
      }

      const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL;
      const appUrl = process.env.NODE_ENV === 'production'
        ? configuredAppUrl
        : request.nextUrl.origin;
      if (!appUrl) {
        return NextResponse.json(
          { success: false, error: 'URL publique de retour non configurée' },
          { status: 500 }
        );
      }

      let callbackUrl: URL;
      try {
        callbackUrl = new URL('/paiement', appUrl);
      } catch {
        return NextResponse.json(
          { success: false, error: 'URL publique de retour invalide' },
          { status: 500 }
        );
      }
      if (process.env.NODE_ENV === 'production' && callbackUrl.protocol !== 'https:') {
        return NextResponse.json(
          { success: false, error: 'L’URL de retour doit utiliser HTTPS' },
          { status: 500 }
        );
      }
      callbackUrl.searchParams.set('order', order.order_number);
      callbackUrl.searchParams.set('token', tracking_token);
      callbackUrl.searchParams.set('return', '1');
      callbackUrl.searchParams.set('country', 'BJ');
      callbackUrl.searchParams.set('payment_method', payment_method || 'mobile_money');

      const findActiveSasPaySession = async () => supabase
        .from('saspay_checkout_sessions')
        .select('id, provider_session_id, checkout_url, status, description')
        .eq('payment_id', payment.id)
        .in('status', ['creating', 'pending', 'unknown'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const existingSessionResult = await findActiveSasPaySession();
      if (existingSessionResult.error) {
        console.error('[PAYMENT_INITIATE] SasPay session lookup failed:', existingSessionResult.error.message);
        return NextResponse.json(
          { success: false, error: 'Le service de paiement est temporairement indisponible' },
          { status: 503 }
        );
      }

      let existingSession = existingSessionResult.data;
      if (existingSession?.status === 'pending' && existingSession.checkout_url) {
        const { error: updateError } = await supabase
          .from('payments')
          .update({
            provider: 'saspay',
            country: 'BJ',
            payment_method: payment_method || 'mobile_money',
            payment_url: existingSession.checkout_url,
            ...(payment.status === 'failed' ? { status: 'pending', failure_reason: null } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', payment.id);
        if (updateError) {
          console.error('[PAYMENT_INITIATE] SasPay existing session payment update failed:', updateError.message);
          return NextResponse.json(
            { success: false, error: 'Impossible de préparer le paiement SasPay' },
            { status: 500 }
          );
        }
        const response = {
          success: true,
          provider: 'saspay',
          payment_url: existingSession.checkout_url,
        };
        await storeResponse(200, response);
        return NextResponse.json(response);
      }
      if (existingSession) {
        const response = { success: true, provider: 'saspay', pending_confirmation: true };
        await storeResponse(202, response);
        return NextResponse.json(response, { status: 202 });
      }

      const description = `ATEMI-${payment.id}`;
      const { data: session, error: insertError } = await supabase
        .from('saspay_checkout_sessions')
        .insert({
          payment_id: payment.id,
          description,
          status: 'creating',
        })
        .select('id')
        .single();

      if (insertError || !session) {
        if (insertError?.code === '23505') {
          const racedSessionResult = await findActiveSasPaySession();
          const racedSession = racedSessionResult.data;
          if (racedSession?.status === 'pending' && racedSession.checkout_url) {
            const response = {
              success: true,
              provider: 'saspay',
              payment_url: racedSession.checkout_url,
            };
            await storeResponse(200, response);
            return NextResponse.json(response);
          }
          if (racedSession) {
            const response = { success: true, provider: 'saspay', pending_confirmation: true };
            await storeResponse(202, response);
            return NextResponse.json(response, { status: 202 });
          }
        }
        console.error('[PAYMENT_INITIATE] SasPay session reservation failed:', insertError?.message);
        return NextResponse.json(
          { success: false, error: 'Le service de paiement est temporairement indisponible' },
          { status: 503 }
        );
      }

      const { error: paymentUpdateError } = await supabase
        .from('payments')
        .update({
          provider: 'saspay',
          country: 'BJ',
          payment_method: payment_method || 'mobile_money',
          payment_url: null,
          ...(payment.status === 'failed' ? { status: 'pending', failure_reason: null } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id);

      if (paymentUpdateError) {
        console.error('[PAYMENT_INITIATE] SasPay payment metadata update failed:', paymentUpdateError.message);
        await supabase
          .from('saspay_checkout_sessions')
          .update({ status: 'unknown', updated_at: new Date().toISOString() })
          .eq('id', session.id);
        return NextResponse.json(
          { success: false, error: 'Impossible de préparer le paiement SasPay' },
          { status: 500 }
        );
      }

      let checkout;
      try {
        checkout = await new SasPayPaymentProvider(config).createCheckoutSession({
          amount: payment.amount,
          country: 'BJ',
          customerEmail: order.customer_email || '',
          customerName: order.customer_name,
          customerPhone: order.customer_phone,
          description,
          returnUrl: callbackUrl.toString(),
          paymentId: payment.id,
          orderId: order.id,
        });
      } catch (error) {
        console.error('[PAYMENT_INITIATE] SasPay checkout creation failed:', error instanceof Error ? error.message : String(error));
        await supabase
          .from('saspay_checkout_sessions')
          .update({ status: 'unknown', updated_at: new Date().toISOString() })
          .eq('id', session.id);
        return NextResponse.json(
          { success: false, error: 'Impossible de contacter le fournisseur de paiement' },
          { status: 502 }
        );
      }

      const { error: sessionUpdateError } = await supabase
        .from('saspay_checkout_sessions')
        .update({
          provider_session_id: checkout.id,
          checkout_url: checkout.checkoutUrl,
          status: 'pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.id);
      if (sessionUpdateError) {
        console.error('[PAYMENT_INITIATE] SasPay session update failed:', sessionUpdateError.message);
        const response = { success: true, provider: 'saspay', pending_confirmation: true };
        await storeResponse(202, response);
        return NextResponse.json(response, { status: 202 });
      }

      const { error: urlUpdateError } = await supabase
        .from('payments')
        .update({ payment_url: checkout.checkoutUrl, updated_at: new Date().toISOString() })
        .eq('id', payment.id);
      if (urlUpdateError) {
        console.error('[PAYMENT_INITIATE] SasPay payment URL update failed:', urlUpdateError.message);
        const response = { success: true, provider: 'saspay', pending_confirmation: true };
        await storeResponse(202, response);
        return NextResponse.json(response, { status: 202 });
      }

      const response = {
        success: true,
        provider: 'saspay',
        payment_url: checkout.checkoutUrl,
      };
      await storeResponse(200, response);
      return NextResponse.json(response);
    }

    if (config.provider === 'kkiapay') {
      if (!config.apiKey || !config.privateKey || !config.secretKey) {
        return NextResponse.json(
          { success: false, error: 'Les clés KKiaPay publique, privée et secrète doivent être configurées' },
          { status: 503 }
        );
      }
      const { error: updateError } = await supabase
        .from('payments')
        .update({
          provider: 'kkiapay',
          country: country?.toUpperCase() || 'BJ',
          payment_method: payment_method || 'mobile_money',
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id);

      if (updateError) {
        console.error('[PAYMENT_INITIATE] KKiaPay metadata update failed:', updateError.message);
        return NextResponse.json(
          { success: false, error: 'Impossible de préparer le paiement KKiaPay' },
          { status: 500 }
        );
      }

      const response = {
        success: true,
        provider: 'kkiapay',
        amount: payment.amount,
        public_key: config.apiKey,
        sandbox: config.sandbox,
        transaction_id: payment.provider_transaction_id,
        country: country?.toUpperCase() || 'BJ',
        customer: {
          name: order.customer_name,
          phone: order.customer_phone,
          email: order.customer_email,
        },
      };
      await storeResponse(200, response);
      return NextResponse.json(response);
    }

    if (config.isMock) {
      const { error: updateError } = await supabase
        .from('payments')
        .update({
          provider: 'mock',
          country: country?.toUpperCase() || null,
          payment_method: payment_method || 'mobile_money',
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id);
      if (updateError) {
        console.error('[PAYMENT_INITIATE] mock metadata update failed:', updateError.message);
        return NextResponse.json(
          { success: false, error: 'Impossible de préparer la simulation de paiement' },
          { status: 500 }
        );
      }
      const response = { success: true, provider: 'mock', amount: payment.amount };
      await storeResponse(200, response);
      return NextResponse.json(response);
    }

    // If transaction_reference exists but payment_url is missing, the DB update
    // failed after FedaPay transaction creation. Also detect failed provider
    // transactions so a retry gets a fresh payment session.
    if (payment.transaction_reference) {
      if (config.provider === 'fedapay') {
        const baseUrl = getFedaPayBaseUrl(config.apiSecret);
        try {
          const storedTransactionReference = payment.transaction_reference;
          const providerTransactionId = payment.provider_transaction_id ||
            (/^\d+$/.test(storedTransactionReference) ? storedTransactionReference : '');
          if (!providerTransactionId) {
            return NextResponse.json(
              { success: false, error: 'Identifiant de transaction FedaPay introuvable' },
              { status: 502 }
            );
          }

          const transaction = await getFedaPayTransaction(
            providerTransactionId,
            config.apiSecret,
            baseUrl
          );
          const transactionReferenceMatches =
            transaction.reference === storedTransactionReference ||
            (/^\d+$/.test(storedTransactionReference) && transaction.id === storedTransactionReference);
          if (
            transaction.id !== providerTransactionId ||
            !transactionReferenceMatches ||
            transaction.amount !== payment.amount ||
            (transaction.currency !== null && transaction.currency !== payment.currency) ||
            (transaction.currency === null && transaction.currencyId === null)
          ) {
            console.error('[PAYMENT_INITIATE] Existing FedaPay transaction does not match the payment row:', {
              paymentId: payment.id,
              providerTransactionId,
            });
            return NextResponse.json(
              { success: false, error: 'La transaction FedaPay existante ne correspond pas au paiement attendu' },
              { status: 502 }
            );
          }

          const providerStatus = String(transaction.status || '').toLowerCase();
          if (providerStatus === 'approved') {
            const response = { success: true, pending_confirmation: true };
            await storeResponse(200, response);
            return NextResponse.json(response);
          }
          if (providerStatus === 'pending') {
            const paymentUrl = transaction.paymentUrl || payment.payment_url ||
              await createFedaPayPaymentUrl(transaction.id, config.apiSecret, baseUrl);
            const { error: urlError } = await supabase
              .from('payments')
              .update({ payment_url: paymentUrl, updated_at: new Date().toISOString() })
              .eq('id', payment.id);
            if (urlError) {
              console.error('[PAYMENT_INITIATE] FedaPay payment URL update failed:', urlError.message);
              return NextResponse.json(
                { success: false, error: 'Impossible d’enregistrer le lien de paiement FedaPay' },
                { status: 500 }
              );
            }
            const response = { success: true, payment_url: paymentUrl };
            await storeResponse(200, response);
            return NextResponse.json(response);
          }

          if (!['declined', 'canceled', 'cancelled', 'failed', 'expired'].includes(providerStatus)) {
            console.error('[PAYMENT_INITIATE] FedaPay returned an unrecognized transaction status:', providerStatus);
            return NextResponse.json(
              { success: false, error: 'Statut de la transaction FedaPay impossible à vérifier' },
              { status: 502 }
            );
          }
        } catch (error) {
          console.error('[PAYMENT_INITIATE] FedaPay transaction lookup failed:', error);
          return NextResponse.json(
            { success: false, error: 'Impossible de vérifier la transaction existante chez FedaPay' },
            { status: 502 }
          );
        }
      }
    }

    if (config.provider !== 'fedapay') {
      return NextResponse.json(
        { success: false, error: 'Aucun fournisseur de paiement reel configure' },
        { status: 501 }
      );
    }

    const baseUrl = getFedaPayBaseUrl(config.apiSecret);
    const paymentCountry = (country || 'BJ').toUpperCase();
    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    const appUrl = process.env.NODE_ENV === 'production'
      ? configuredAppUrl
      : request.nextUrl.origin;
    if (!appUrl) {
      return NextResponse.json(
        { success: false, error: 'URL publique de retour non configurée' },
        { status: 500 }
      );
    }
    let callbackUrl: URL;
    try {
      callbackUrl = new URL('/paiement', appUrl);
    } catch {
      return NextResponse.json(
        { success: false, error: 'URL publique de retour invalide' },
        { status: 500 }
      );
    }
    if (process.env.NODE_ENV === 'production' && callbackUrl.protocol !== 'https:') {
      return NextResponse.json(
        { success: false, error: 'L’URL de retour doit utiliser HTTPS' },
        { status: 500 }
      );
    }
    callbackUrl.searchParams.set('order', order.order_number);
    callbackUrl.searchParams.set('token', tracking_token);
    callbackUrl.searchParams.set('return', '1');
    callbackUrl.searchParams.set('country', paymentCountry);
    callbackUrl.searchParams.set('payment_method', payment_method || 'mobile_money');

    const nameParts = (order.customer_name || '').trim().split(' ');
    const firstname = nameParts[0] || 'Client';
    const lastname = nameParts.slice(1).join(' ') || 'Atemi';
    const phone = normalizeFedaPayPhone(order.customer_phone || '', paymentCountry);
    if (!phone) {
      return NextResponse.json(
        { success: false, error: 'Numéro de téléphone invalide pour le paiement Mobile Money' },
        { status: 400 }
      );
    }
    const customer: Record<string, unknown> = {
      firstname,
      lastname,
      phone_number: { number: phone, country: paymentCountry.toLowerCase() },
    };
    if (order.customer_email) customer.email = order.customer_email;

    let transaction;
    try {
      transaction = await createFedaPayTransaction({
        apiSecret: config.apiSecret,
        baseUrl,
        body: {
          // BIZ-015: le modèle est intégralement en full_payment.
          description: `Paiement intégral commande ${order.order_number}`,
          amount: payment.amount,
          currency: { iso: 'XOF' },
          callback_url: callbackUrl.toString(),
          custom_metadata: {
            order_id: order.id,
            order_number: order.order_number,
            payment_id: payment.id,
          },
          customer,
        },
      });
    } catch (error) {
      console.error('[PAYMENT_INITIATE] FedaPay transaction creation failed:', error);
      return NextResponse.json({ success: false, error: 'Impossible de contacter le fournisseur de paiement' }, { status: 502 });
    }

    if (!transaction?.reference || !transaction?.id) {
      return NextResponse.json({ success: false, error: 'Reponse invalide du fournisseur de paiement' }, { status: 502 });
    }

    const { error: updateError } = await supabase
      .from('payments')
      .update({
        provider: 'fedapay',
        transaction_reference: transaction.reference,
        provider_transaction_id: String(transaction.id),
        payment_url: null,
        country: country?.toUpperCase() || null,
        payment_method: payment_method || 'mobile_money',
        ...(payment.status === 'failed' ? { status: 'pending', failure_reason: null } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.id);

    if (updateError) {
      console.error('[PAYMENT_INITIATE] FedaPay transaction metadata update failed:', updateError.message);
      return NextResponse.json({ success: false, error: "Erreur lors de l'enregistrement du paiement" }, { status: 500 });
    }

    let paymentUrl: string;
    try {
      paymentUrl = await createFedaPayPaymentUrl(
        String(transaction.id),
        config.apiSecret,
        baseUrl
      );
    } catch (error) {
      console.error('[PAYMENT_INITIATE] FedaPay payment link creation failed:', error);
      return NextResponse.json(
        { success: false, error: 'Impossible de créer le lien de paiement FedaPay' },
        { status: 502 }
      );
    }

    const { error: urlUpdateError } = await supabase
      .from('payments')
      .update({ payment_url: paymentUrl, updated_at: new Date().toISOString() })
      .eq('id', payment.id);
    if (urlUpdateError) {
      console.error('[PAYMENT_INITIATE] FedaPay payment URL update failed:', urlUpdateError.message);
      return NextResponse.json(
        { success: false, error: 'Impossible d’enregistrer le lien de paiement FedaPay' },
        { status: 500 }
      );
    }

    await storeResponse(200, {
      success: true,
      payment_url: paymentUrl,
    });

    return NextResponse.json({ success: true, payment_url: paymentUrl });
  } catch (error: unknown) {
    // The exported wrapper owns cleanup and error reporting.
    throw error;
  }
}

export async function GET() {
  return NextResponse.json({ success: false, error: 'Methode non autorisee' }, { status: 405 });
}