import type { SupabaseClient } from '@supabase/supabase-js';
import { getPaymentConfig } from './config';
import { dispatchPaymentActions } from './dispatch';
import { SasPayPaymentProvider, type SasPayCheckoutStatus } from './providers/saspay';
import type { PaymentConfirmation } from './types';

type SasPaySession = {
  id: string;
  payment_id: string;
  provider_session_id: string | null;
  provider_transaction_id: string | null;
  description: string;
  status: string;
};

type ReconciliationResult =
  | { status: 'pending' }
  | { status: 'failed' }
  | { status: 'paid'; alreadyProcessed: boolean; orderNumber: string };

function getProvider() {
  return new SasPayPaymentProvider(getPaymentConfig());
}

export async function reconcileSasPayCheckout(
  supabase: SupabaseClient,
  paymentId: string
): Promise<ReconciliationResult> {
  const { data: session, error } = await supabase
    .from('saspay_checkout_sessions')
    .select('id, payment_id, provider_session_id, provider_transaction_id, description, status')
    .eq('payment_id', paymentId)
    .in('status', ['pending', 'unknown'])
    .maybeSingle();
  if (error) {
    throw new Error('SasPay checkout session unavailable for reconciliation');
  }
  if (!session) return getPersistedPaymentOutcome(supabase, paymentId);
  if (!session.provider_session_id) return { status: 'pending' };

  const provider = getProvider();
  const checkout = await provider.getCheckoutStatus(session.provider_session_id);
  if (checkout.id !== session.provider_session_id) {
    throw new Error('SasPay returned a different checkout session');
  }

  if (checkout.status === 'PENDING') return { status: 'pending' };
  if (checkout.status === 'EXPIRED' || checkout.status === 'CANCELLED') {
    const { error: updateError } = await supabase
      .from('saspay_checkout_sessions')
      .update({ status: checkout.status.toLowerCase(), updated_at: new Date().toISOString() })
      .eq('id', session.id)
      .in('status', ['pending', 'unknown']);
    if (updateError) throw new Error('Could not persist SasPay checkout status');
    return { status: 'failed' };
  }
  if (!checkout.transactionId) {
    throw new Error('Paid SasPay checkout is missing its transaction ID');
  }

  const verification = await provider.getPaymentStatus(checkout.transactionId);
  if (checkout.transactionId !== verification.providerTransactionId) {
    throw new Error('SasPay checkout and verified transaction do not match');
  }
  return confirmVerifiedSasPayPayment(supabase, session, verification, checkout);
}

export async function reconcileSasPayWebhook(
  supabase: SupabaseClient,
  transactionId: string
): Promise<ReconciliationResult> {
  const verification = await getProvider().getPaymentStatus(transactionId);
  if (verification.providerTransactionId !== transactionId) {
    throw new Error('SasPay verified a different transaction');
  }
  const description = verification.metadata?.description;
  if (typeof description !== 'string' || !description) {
    throw new Error('Verified SasPay payment is missing its checkout description');
  }
  const { data: session, error } = await supabase
    .from('saspay_checkout_sessions')
    .select('id, payment_id, provider_session_id, provider_transaction_id, description, status')
    .eq('description', description)
    .maybeSingle();
  if (error || !session) {
    throw new Error('No local SasPay checkout matches the verified transaction');
  }
  return confirmVerifiedSasPayPayment(supabase, session, verification);
}

async function confirmVerifiedSasPayPayment(
  supabase: SupabaseClient,
  session: SasPaySession,
  verification: PaymentConfirmation,
  checkout?: SasPayCheckoutStatus
): Promise<ReconciliationResult> {
  if (verification.currency !== 'XOF') {
    throw new Error('Verified SasPay transaction has an unexpected currency');
  }
  if (verification.metadata?.description !== session.description) {
    throw new Error('Verified SasPay transaction does not match the reserved checkout');
  }

  const { data: payment, error: paymentError } = await supabase
    .from('payments')
    .select('id, order_id, payment_type, amount, currency, status, provider_transaction_id')
    .eq('id', session.payment_id)
    .eq('provider', 'saspay')
    .single();
  if (paymentError || !payment) throw new Error('SasPay payment row could not be found');

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('id, order_number, status, deposit_amount, total_amount')
    .eq('id', payment.order_id)
    .single();
  if (orderError || !order) throw new Error('Order for SasPay payment could not be found');

  const expectedAmount = payment.payment_type === 'full_payment'
    ? order.total_amount
    : payment.payment_type === 'deposit'
      ? order.deposit_amount
      : null;
  if (
    expectedAmount === null ||
    payment.currency !== 'XOF' ||
    payment.amount !== expectedAmount ||
    verification.amount !== payment.amount
  ) {
    throw new Error('Verified SasPay amount does not match the order');
  }
  if (
    payment.provider_transaction_id &&
    payment.provider_transaction_id !== verification.providerTransactionId
  ) {
    throw new Error('Verified SasPay transaction is already linked to a different payment');
  }
  if (
    session.provider_transaction_id &&
    session.provider_transaction_id !== verification.providerTransactionId
  ) {
    throw new Error('Verified SasPay transaction does not match the reserved checkout');
  }

  if (verification.status === 'pending') return { status: 'pending' };
  if (verification.status === 'failed') {
    if (payment.status === 'paid') {
      return { status: 'paid', alreadyProcessed: true, orderNumber: order.order_number };
    }
    if (!['creating', 'pending', 'unknown'].includes(session.status)) {
      return { status: 'failed' };
    }
    if (payment.status === 'pending') {
      const { data: failedPayment, error: failureError } = await supabase
        .from('payments')
        .update({
          status: 'failed',
          failure_reason: 'Transaction refusée par SasPay',
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();
      if (failureError) throw new Error('Could not persist SasPay payment failure');
      if (!failedPayment) {
        const { data: latestPayment, error: latestPaymentError } = await supabase
          .from('payments')
          .select('status')
          .eq('id', payment.id)
          .single();
        if (latestPaymentError) throw new Error('Could not verify the current SasPay payment status');
        if (latestPayment.status === 'paid') {
          const { error: completedSessionError } = await supabase
            .from('saspay_checkout_sessions')
            .update({
              status: 'paid',
              provider_transaction_id: verification.providerTransactionId,
              transaction_reference: String(verification.metadata?.reference || ''),
              updated_at: new Date().toISOString(),
            })
            .eq('id', session.id);
          if (completedSessionError) throw new Error('Could not persist completed SasPay session');
          return { status: 'paid', alreadyProcessed: true, orderNumber: order.order_number };
        }
        if (latestPayment.status !== 'failed') {
          throw new Error('SasPay payment status changed during failure reconciliation');
        }
      }
    }
    const { error: sessionError } = await supabase
      .from('saspay_checkout_sessions')
      .update({
        status: 'failed',
        provider_transaction_id: verification.providerTransactionId,
        transaction_reference: String(verification.metadata?.reference || ''),
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id);
    if (sessionError) throw new Error('Could not persist SasPay session failure');
    return { status: 'failed' };
  }

  if (!verification.metadata?.reference) {
    throw new Error('Verified SasPay transaction is missing reference data');
  }
  if (checkout && checkout.id !== session.provider_session_id) {
    throw new Error('SasPay checkout and transaction do not match');
  }
  if (
    checkout?.transactionStatus &&
    checkout.transactionStatus !== 'SUCCESS'
  ) {
    throw new Error('SasPay checkout and verified transaction statuses do not match');
  }
  if (
    checkout?.transactionReference &&
    checkout.transactionReference !== verification.metadata.reference
  ) {
    throw new Error('SasPay checkout and verified transaction references do not match');
  }
  if (payment.status === 'paid') {
    const { error: alreadyPaidError } = await supabase
      .from('saspay_checkout_sessions')
      .update({
        status: 'paid',
        provider_transaction_id: verification.providerTransactionId,
        transaction_reference: String(verification.metadata.reference),
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id);
    if (alreadyPaidError) throw new Error('Could not persist completed SasPay session');
    return { status: 'paid', alreadyProcessed: true, orderNumber: order.order_number };
  }
  if (payment.status !== 'pending') {
    throw new Error('SasPay payment row is not awaiting confirmation');
  }
  if (order.status !== 'pending_payment') {
    throw new Error('Order is not awaiting SasPay payment');
  }

  const { error: paymentMetadataError } = await supabase
    .from('payments')
    .update({
      provider_transaction_id: verification.providerTransactionId,
      transaction_reference: String(verification.metadata.reference),
      verified_at: new Date().toISOString(),
      failure_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', payment.id);
  if (paymentMetadataError) throw new Error('Could not persist verified SasPay transaction');

  const rpcName = payment.payment_type === 'full_payment'
    ? 'confirm_full_payment'
    : 'confirm_deposit_payment';
  const { data: rpcData, error: rpcError } = await supabase.rpc(rpcName, {
    p_payment_id: payment.id,
    p_transaction_reference: verification.metadata.reference,
    p_payment_method: 'mobile_money',
  });
  if (rpcError) throw new Error('SasPay payment confirmation RPC failed');

  const { error: sessionUpdateError } = await supabase
    .from('saspay_checkout_sessions')
    .update({
      status: 'paid',
      provider_transaction_id: verification.providerTransactionId,
      transaction_reference: String(verification.metadata.reference),
      updated_at: new Date().toISOString(),
    })
    .eq('id', session.id);
  if (sessionUpdateError) throw new Error('Could not persist completed SasPay session');

  if (rpcData?.already_processed !== true) {
    dispatchPaymentActions(order.id, order.order_number).catch((error: unknown) => {
      console.error('[SASPAY_POST_PAYMENT_ACTIONS_FAILED]', {
        orderId: order.id,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
  return {
    status: 'paid',
    alreadyProcessed: rpcData?.already_processed === true,
    orderNumber: rpcData?.order_number || order.order_number,
  };
}

async function getPersistedPaymentOutcome(
  supabase: SupabaseClient,
  paymentId: string
): Promise<ReconciliationResult> {
  const { data: payment, error: paymentError } = await supabase
    .from('payments')
    .select('status, order_id')
    .eq('id', paymentId)
    .eq('provider', 'saspay')
    .single();
  if (paymentError || !payment) {
    throw new Error('SasPay payment row could not be found');
  }

  if (payment.status === 'paid') {
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('order_number')
      .eq('id', payment.order_id)
      .single();
    if (orderError || !order) throw new Error('Order for SasPay payment could not be found');
    return { status: 'paid', alreadyProcessed: true, orderNumber: order.order_number };
  }
  if (payment.status === 'failed') return { status: 'failed' };

  const { data: latestSession, error: sessionError } = await supabase
    .from('saspay_checkout_sessions')
    .select('status')
    .eq('payment_id', paymentId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (sessionError) throw new Error('Could not read the latest SasPay checkout status');
  if (latestSession && ['failed', 'expired', 'cancelled'].includes(latestSession.status)) {
    return { status: 'failed' };
  }
  return { status: 'pending' };
}
