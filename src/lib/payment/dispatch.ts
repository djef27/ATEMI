/**
 * Payment dispatch — shared module for post-payment automations.
 *
 * Called AFTER confirm_deposit_payment RPC succeeds.
 * All actions are fire-and-forget: errors are logged but never block the response.
 *
 * Automations:
 *   1. Generate receipt number (unique per order)
 *   2. Send payment confirmation email to customer
 *   3. Dispatch pending WhatsApp notifications (vendors + admin)
 *
 * IDEMPOTENCE:
 *   - The RPC confirm_deposit_payment already checks payment.status = 'paid'
 *   - If called twice for the same order, receipt_number is already set (won't regenerate)
 *   - WhatsApp dispatch reads status='pending' — sent notifications are marked 'sent'
 *   - Email is best-effort with logging
 */

import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { sendEmail, paymentConfirmationEmail } from '@/lib/email';
import { dispatchPendingNotifications } from '@/lib/notifications/dispatcher';

// ---------------------------------------------------------------------------
// Full-payment notifications (BIZ-008)
// ---------------------------------------------------------------------------

export interface FullPaymentNotificationRow {
  order_id: string;
  recipient_vendor_id: string | null;
  recipient_profile_id: string | null;
  recipient_phone: string;
  channel: 'whatsapp';
  notification_type: 'new_order_vendor' | 'new_order_admin' | 'new_order_customer';
  message: string;
  status: 'pending';
}

interface FullPaymentNotificationInput {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string | null;
  customerWhatsapp: string | null;
  amount: number;
  items: Array<{ productName: string; quantity: number; lineTotal: number }>;
  vendors: Array<{
    id: string;
    phone: string | null;
    whatsappNumber: string | null;
    items: Array<{ productName: string; quantity: number; lineTotal: number }>;
  }>;
  admins: Array<{ id: string; phone: string | null; whatsappNumber: string | null }>;
}

function formatXof(value: number): string {
  return new Intl.NumberFormat('fr-FR').format(value);
}

function notificationKey(row: FullPaymentNotificationRow): string {
  return [
    row.notification_type,
    row.recipient_vendor_id || '',
    row.recipient_profile_id || '',
    row.recipient_phone,
  ].join(':');
}

/**
 * Build the vendor/admin/customer notifications missing from the production
 * `confirm_full_payment` RPC. Pure function so the exact recipients can be
 * unit-tested without a database.
 */
export function buildFullPaymentNotifications(
  input: FullPaymentNotificationInput
): FullPaymentNotificationRow[] {
  const rows: FullPaymentNotificationRow[] = [];
  const seen = new Set<string>();

  const add = (
    notificationType: FullPaymentNotificationRow['notification_type'],
    recipientPhone: string | null | undefined,
    message: string,
    recipientVendorId: string | null = null,
    recipientProfileId: string | null = null
  ): void => {
    const phone = recipientPhone?.trim();
    if (!phone) return;
    const row: FullPaymentNotificationRow = {
      order_id: input.orderId,
      recipient_vendor_id: recipientVendorId,
      recipient_profile_id: recipientProfileId,
      recipient_phone: phone,
      channel: 'whatsapp',
      notification_type: notificationType,
      message,
      status: 'pending',
    };
    const key = notificationKey(row);
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(row);
  };

  for (const vendor of input.vendors) {
    const lines = vendor.items.length
      ? vendor.items
          .map((item) => `• ${item.productName} × ${item.quantity} — ${formatXof(item.lineTotal)} FCFA`)
          .join('\n')
      : input.items
          .map((item) => `• ${item.productName} × ${item.quantity} — ${formatXof(item.lineTotal)} FCFA`)
          .join('\n');
    add(
      'new_order_vendor',
      vendor.whatsappNumber || vendor.phone,
      `🛍️ NOUVELLE COMMANDE — PAIEMENT INTÉGRAL CONFIRMÉ\n\nCommande : ${input.orderNumber}\n${lines}\nMontant payé : ${formatXof(input.amount)} FCFA`,
      vendor.id
    );
  }

  const recap = [
    `🔔 NOUVELLE COMMANDE — PAIEMENT INTÉGRAL CONFIRMÉ`,
    `Commande : ${input.orderNumber}`,
    `Client : ${input.customerName}`,
    `Montant payé : ${formatXof(input.amount)} FCFA`,
  ].join('\n');
  for (const admin of input.admins) {
    add('new_order_admin', admin.whatsappNumber || admin.phone, recap, null, admin.id);
  }

  add(
    'new_order_customer',
    input.customerWhatsapp || input.customerPhone,
    `✅ COMMANDE ENREGISTRÉE ET PAYÉE\n\nBonjour ${input.customerName},\nVotre commande ${input.orderNumber} est payée (${formatXof(input.amount)} FCFA).`
  );

  return rows;
}

/**
 * Compense l'absence de notifications vendeur/client dans la RPC SQL actuelle.
 * Idempotent: une notification déjà présente pour la même commande, le même
 * type et le même destinataire n'est pas réinsérée.
 */
async function ensureFullPaymentNotifications(
  supabase: ReturnType<typeof createAdminSupabaseClient>,
  orderId: string,
  orderNumber: string
): Promise<void> {
  try {
    const { data: order } = await supabase
      .from('orders')
      .select(
        'id, customer_name, customer_phone, customer_whatsapp, total_amount'
      )
      .eq('id', orderId)
      .single();
    if (!order) return;

    const { data: payment } = await supabase
      .from('payments')
      .select('id, amount, status, payment_type')
      .eq('order_id', orderId)
      .eq('payment_type', 'full_payment')
      .eq('status', 'paid')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!payment) return;

    const { data: itemRows } = await supabase
      .from('order_items')
      .select('product_name, quantity, line_total, vendor_id')
      .eq('order_id', orderId);

    const items = (itemRows || []).map((item) => ({
      productName: item.product_name,
      quantity: item.quantity,
      lineTotal: Number(item.line_total),
    }));
    const vendorIds = Array.from(
      new Set((itemRows || []).map((item) => item.vendor_id).filter(Boolean))
    ) as string[];

    const { data: vendorRows } = vendorIds.length
      ? await supabase
          .from('vendors')
          .select('id, phone, whatsapp_number')
          .in('id', vendorIds)
      : { data: [] };
    const { data: adminRows } = await supabase
      .from('profiles')
      .select('id, phone, whatsapp_number')
      .eq('role', 'admin')
      .eq('is_active', true);

    const candidates = buildFullPaymentNotifications({
      orderId,
      orderNumber,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      customerWhatsapp: order.customer_whatsapp,
      amount: Number(payment.amount ?? order.total_amount),
      items,
      vendors: (vendorRows || []).map((vendor) => ({
        id: vendor.id,
        phone: vendor.phone,
        whatsappNumber: vendor.whatsapp_number,
        items: (itemRows || [])
          .filter((item) => item.vendor_id === vendor.id)
          .map((item) => ({
            productName: item.product_name,
            quantity: item.quantity,
            lineTotal: Number(item.line_total),
          })),
      })),
      admins: (adminRows || []).map((admin) => ({
        id: admin.id,
        phone: admin.phone,
        whatsappNumber: admin.whatsapp_number,
      })),
    });

    if (candidates.length === 0) return;

    const { data: existingRows } = await supabase
      .from('notifications')
      .select('notification_type, recipient_vendor_id, recipient_profile_id, recipient_phone')
      .eq('order_id', orderId);
    const existing = new Set(
      (existingRows || []).map((row) =>
        [
          row.notification_type,
          row.recipient_vendor_id || '',
          row.recipient_profile_id || '',
          row.recipient_phone || '',
        ].join(':')
      )
    );
    const missing = candidates.filter((row) => !existing.has(notificationKey(row)));
    if (missing.length === 0) return;

    const { error } = await supabase.from('notifications').insert(missing);
    if (error) {
      console.error('[Dispatch] Failed to create full-payment notifications:', error.message);
      return;
    }
    console.info('[FULL_PAYMENT_NOTIFICATIONS_CREATED]', { orderId, count: missing.length });
  } catch (err) {
    console.error('[Dispatch] Full-payment notification error:', err);
  }
}

// ---------------------------------------------------------------------------
// Receipt number generation
// ---------------------------------------------------------------------------

/**
 * Generate a unique receipt number: ATEMI-YYYYMMDD-XXXX
 * Uses the order ID suffix for uniqueness.
 * Only generates if receipt_number is not already set (idempotent).
 */
async function generateReceiptNumber(
  supabase: ReturnType<typeof createAdminSupabaseClient>,
  orderId: string,
  orderNumber: string
): Promise<string | null> {
  // Check if receipt number already exists (idempotent)
  const { data: existing } = await supabase
    .from('orders')
    .select('receipt_number')
    .eq('id', orderId)
    .single();

  if (existing?.receipt_number) {
    return existing.receipt_number;
  }

  // Generate: ATEMI-YYYYMMDD-XXXX (XXXX = 4 last chars of order UUID)
  const now = new Date();
  const dateStr = now.getFullYear().toString() +
    (now.getMonth() + 1).toString().padStart(2, '0') +
    now.getDate().toString().padStart(2, '0');
  const suffix = orderNumber.slice(-6).toUpperCase();
  const receiptNumber = `ATEMI-${dateStr}-${suffix}`;

  // Store (idempotent — only if not already set)
  const { error } = await supabase
    .from('orders')
    .update({ receipt_number: receiptNumber, updated_at: now.toISOString() })
    .eq('id', orderId)
    .is('receipt_number', null);

  if (error) {
    console.error('[Dispatch] Failed to store receipt_number:', error.message);
    return null;
  }

  console.log(`[Dispatch] Receipt number generated: ${receiptNumber} for order ${orderNumber}`);
  return receiptNumber;
}

// ---------------------------------------------------------------------------
// Email dispatch
// ---------------------------------------------------------------------------

async function sendPaymentConfirmationEmail(
  supabase: ReturnType<typeof createAdminSupabaseClient>,
  orderId: string,
  orderNumber: string,
  receiptNumber: string | null
): Promise<void> {
  try {
    // Get order details
    const { data: order } = await supabase
      .from('orders')
      .select('customer_name, customer_email, delivery_address, tracking_token')
      .eq('id', orderId)
      .single();

    if (!order?.customer_email) {
      console.log(`[Dispatch] No customer email for order ${orderNumber} — skipping email`);
      return;
    }

    // Get order items
    const { data: items } = await supabase
      .from('order_items')
      .select('product_name, quantity, unit_price')
      .eq('order_id', orderId);

    if (!items || items.length === 0) {
      console.log(`[Dispatch] No items for order ${orderNumber} — skipping email`);
      return;
    }

    // Get payment details
    let { data: payment } = await supabase
      .from('payments')
      .select('amount, transaction_reference')
      .eq('order_id', orderId)
      .eq('payment_type', 'full_payment')
      .single();

    if (!payment) {
      const legacy = await supabase
        .from('payments')
        .select('amount, transaction_reference')
        .eq('order_id', orderId)
        .eq('payment_type', 'deposit')
        .single();
      payment = legacy.data;
    }

    const emailData = paymentConfirmationEmail({
      orderNumber,
      customerName: order.customer_name?.trim() || 'Client',
      receiptNumber: receiptNumber || orderNumber,
      items: items.map(i => ({
        name: i.product_name,
        quantity: i.quantity,
        price: i.unit_price,
      })),
      depositPaid: payment?.amount || 0,
      transactionReference: payment?.transaction_reference || '',
      deliveryAddress: order.delivery_address || undefined,
      trackingToken: order.tracking_token,
    });

    const result = await sendEmail({
      to: order.customer_email,
      ...emailData,
    });

    if (result.success) {
      console.log(`[Dispatch] Payment confirmation email sent to ${order.customer_email}`);
    } else {
      console.error(`[Dispatch] Email failed for order ${orderNumber}:`, result.error);
    }
  } catch (err) {
    console.error(`[Dispatch] Email dispatch error for order ${orderNumber}:`, err);
  }
}

// ---------------------------------------------------------------------------
// WhatsApp dispatch (shared between webhook and confirm)
// ---------------------------------------------------------------------------

/**
 * Route toute la file WhatsApp par le dispatcher central UNIQUE
 * (claim atomique + retry). Jamais d'envoi direct ici : tout passe par
 * notification pending -> sending -> tentative -> sent / retry / failed.
 */
async function dispatchWhatsAppNotifications(
  supabase: ReturnType<typeof createAdminSupabaseClient>
): Promise<void> {
  try {
    const summary = await dispatchPendingNotifications({ supabase });
    console.info('[AUTOMATIONS_WHATSAPP_DISPATCHED]', summary);
  } catch (err) {
    console.error('[AUTOMATIONS_WHATSAPP_FAILED]', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ---------------------------------------------------------------------------
// Main dispatch function — called after confirm_deposit_payment RPC
// ---------------------------------------------------------------------------

/**
 * Dispatch all post-payment automations.
 * Called fire-and-forget after confirm_deposit_payment RPC succeeds.
 *
 * @param orderId - The order ID (UUID)
 * @param orderNumber - The order number (human-readable)
 */
export async function dispatchPaymentActions(
  orderId: string,
  orderNumber: string
): Promise<void> {
  const supabase = createAdminSupabaseClient();
  console.info('[AUTOMATIONS_STARTED]', { orderId, orderNumber });

  // 1. Generate receipt number (idempotent)
  const receiptNumber = await generateReceiptNumber(supabase, orderId, orderNumber);

  // 2. Send payment confirmation email (best-effort)
  await sendPaymentConfirmationEmail(supabase, orderId, orderNumber, receiptNumber);

  // 3. Compense les notifications manquantes de confirm_full_payment (BIZ-008)
  await ensureFullPaymentNotifications(supabase, orderId, orderNumber);

  // 4. Dispatch pending WhatsApp notifications (vendors + admin)
  await dispatchWhatsAppNotifications(supabase);
  console.info('[AUTOMATIONS_COMPLETED]', {
    orderId,
    orderNumber,
    receiptGenerated: Boolean(receiptNumber),
  });
}
