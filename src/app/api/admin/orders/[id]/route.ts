import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth } from '@/lib/auth-helpers';
import { sendEmail, orderStatusEmail } from '@/lib/email';
import {
  ADMIN_UPDATEABLE_STATUSES,
  getExpectedPaymentType,
  hasConfirmedPayment,
  isOrderStatusTerminal,
} from '@/lib/order-status';
import type { OrderStatus } from '@/types';

const orderStatusSchema = z.object({
  status: z
    .string()
    .refine((s): s is OrderStatus => (ADMIN_UPDATEABLE_STATUSES as string[]).includes(s), {
      message: 'statut de commande invalide',
    })
    .optional(),
  note: z.string().max(1000).optional(),
  supplier_status: z.string().max(50).optional(),
  supplier_paid_amount: z.number().int().nonnegative().optional(),
  supplier_paid_at: z.string().datetime().nullable().optional(),
  supplier_payment_method: z.string().max(100).nullable().optional(),
  supplier_payment_reference: z.string().max(200).nullable().optional(),
  supplier_payment_proof_url: z.string().url().nullable().optional(),
  supplier_payment_declared: z.boolean().optional(),
  supplier_transmitted_at: z.string().datetime().nullable().optional(),
  supplier_preparation_status: z.string().max(100).nullable().optional(),
  shipped_at: z.string().datetime().nullable().optional(),
  carrier: z.string().max(100).nullable().optional(),
  tracking_number: z.string().max(100).nullable().optional(),
  delivered_at: z.string().datetime().nullable().optional(),
  // BIZ-007: only used as an attestation for legacy orders without a
  // payment_model; it never overrides the payments table for modern orders.
  payment_status: z.literal('paid').optional(),
  payment_reconciliation_note: z.string().trim().min(5, 'Motif de rapprochement trop court').max(500).optional(),
});

// ---------------------------------------------------------------------------
// GET /api/admin/orders/[id] — Order detail (items, payments, status history)
// ---------------------------------------------------------------------------

export const GET = withAdminAuth(async (request, { supabase, params }) => {
  const { id } = await params;
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', id)
    .single();

  if (orderError || !order) {
    return NextResponse.json({ success: false, error: 'Commande introuvable' }, { status: 404 });
  }

  const [items, payments, history, zone] = await Promise.all([
    supabase.from('order_items').select('*').eq('order_id', id),
    supabase.from('payments').select('*').eq('order_id', id).order('created_at', { ascending: false }),
    supabase
      .from('order_status_history')
      .select('*')
      .eq('order_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('delivery_zones')
      .select('name')
      .eq('id', order.delivery_zone_id || '00000000-0000-0000-0000-000000000000')
      .maybeSingle(),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      ...order,
      items: items.data || [],
      payments: payments.data || [],
      status_history: history.data || [],
      delivery_zone_name: zone.data?.name ?? null,
    },
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/admin/orders/[id] — Update order status
// (history log + stock restore on cancel + best-effort email)
// ---------------------------------------------------------------------------

export const PATCH = withAdminAuth(async (request, { supabase, userId, params }) => {
  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
  }

  const parsed = orderStatusSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message || 'Données invalides';
    return NextResponse.json({ success: false, error: firstError }, { status: 400 });
  }

  const {
    status: newStatus,
    note,
    payment_status,
    payment_reconciliation_note,
    ...supplierUpdates
  } = parsed.data;

  const { data: order, error: fetchError } = await supabase
    .from('orders')
    .select('id, order_number, status, tracking_token, customer_email, customer_name, payment_model')
    .eq('id', id)
    .single();

  if (fetchError || !order) {
    return NextResponse.json({ success: false, error: 'Commande introuvable' }, { status: 404 });
  }

  const suppliedFields = Object.fromEntries(
    Object.entries(supplierUpdates).filter(([, value]) => value !== undefined)
  );
  if (Object.keys(suppliedFields).length > 0) {
    const { data: updatedSupplier, error: supplierError } = await supabase
      .from('orders')
      .update({ ...suppliedFields, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, order_number, updated_at')
      .single();
    if (supplierError || !updatedSupplier) {
      return NextResponse.json(
        { success: false, error: 'Impossible d’enregistrer les informations fournisseur' },
        { status: 500 }
      );
    }
  }

  if (!newStatus) {
    return NextResponse.json({ success: true, data: { id, supplier_updated: true } });
  }

  const oldStatus = order.status as OrderStatus;
  if (oldStatus === newStatus) {
    return NextResponse.json(
      { success: false, error: 'La commande a déjà ce statut' },
      { status: 409 }
    );
  }

  if (isOrderStatusTerminal(oldStatus) && newStatus !== 'cancelled') {
    return NextResponse.json(
      { success: false, error: 'Impossible de modifier une commande au statut terminal' },
      { status: 409 }
    );
  }

  // BIZ-007: `pending_payment` may only move forward once the payment matching
  // the order model is `paid`. Cancellation remains possible at any time.
  if (oldStatus === 'pending_payment' && newStatus !== 'cancelled') {
    const { data: payments, error: paymentsError } = await supabase
      .from('payments')
      .select('payment_type, status')
      .eq('order_id', id);

    const paidConfirmed = !paymentsError && hasConfirmedPayment(
      payments,
      order.payment_model,
      { payment_status, payment_reconciliation_note }
    );

    if (!paidConfirmed) {
      const error = getExpectedPaymentType(order.payment_model) === null
        ? 'Rapprochement explicite requis : fournissez payment_status="paid" et un motif de rapprochement'
        : `Le paiement n'est pas confirmé (paid) : passage à ${newStatus} refusé`;
      return NextResponse.json({ success: false, error }, { status: 409 });
    }
  }

  const now = new Date().toISOString();

  // Optimistic lock: only applies if status unchanged since fetch
  const { data: updated, error: updateError } = await supabase
    .from('orders')
    .update({ status: newStatus, updated_at: now })
    .eq('id', id)
    .eq('status', oldStatus)
    .select('id, order_number, status, updated_at')
    .single();

  if (updateError || !updated) {
    return NextResponse.json(
      { success: false, error: "Commande modifiée pendant l'opération, réessayez" },
      { status: 409 }
    );
  }

  // Status history (best-effort, never blocks the response)
  const historyInsert = supabase.from('order_status_history').insert({
    order_id: id,
    old_status: oldStatus,
    new_status: newStatus,
    changed_by: userId,
    note: note ?? null,
  });

  // Restore product stock when an order is cancelled
  // (stock was decremented atomically inside create_order)
  let stockRestored = false;
  if (newStatus === 'cancelled') {
    const { data: items } = await supabase
      .from('order_items')
      .select('product_id, quantity')
      .eq('order_id', id);

    if (items && items.length > 0) {
      for (const item of items) {
        const { data: product } = await supabase
          .from('products')
          .select('stock')
          .eq('id', item.product_id)
          .single();
        if (!product) continue;
        const restored = product.stock + item.quantity;
        const { error: stockError } = await supabase
          .from('products')
          .update({ stock: restored, updated_at: now })
          .eq('id', item.product_id)
          .eq('stock', product.stock);
        if (!stockError) stockRestored = true;
      }
    }
  }

  await historyInsert;
  console.info('[ADMIN_ORDER_STATUS]', {
    orderId: id,
    orderNumber: order.order_number,
    oldStatus,
    newStatus,
    changedBy: userId,
    stockRestored,
  });

  // Best-effort customer email on status change
  if (order.customer_email) {
    try {
      await sendEmail({
        to: order.customer_email,
        ...orderStatusEmail({
          orderNumber: order.order_number,
          customerName: order.customer_name?.trim() || 'Client',
          status: newStatus,
          trackingToken: order.tracking_token,
        }),
      });
    } catch (err) {
      console.error('[ADMIN_ORDER_STATUS][EMAIL]', err);
    }
  }

  return NextResponse.json({
    success: true,
    data: updated,
    stockRestored,
  });
});

export async function PUT() {
  return NextResponse.json({ success: false, error: 'Méthode non autorisée' }, { status: 405 });
}