import type { OrderStatus } from '@/types';

export const ADMIN_UPDATEABLE_STATUSES: OrderStatus[] = [
  'confirmed',
  'vendor_processing',
  'ready_for_delivery',
  'assigned_to_driver',
  'out_for_delivery',
  'delivered',
  'completed',
  'cancelled',
];

export const VENDOR_UPDATEABLE_STATUSES: OrderStatus[] = [
  'vendor_processing',
  'ready_for_delivery',
];

/**
 * Statuses a vendor may still act on. A vendor only moves an order *forward*
 * through its own two steps, so anything already handed over to a driver or
 * closed must be read-only — otherwise the status `<select>` renders with no
 * matching option and saving it rewinds the order.
 */
export const VENDOR_EDITABLE_CURRENT_STATUSES: OrderStatus[] = [
  'confirmed',
  'vendor_processing',
  'ready_for_delivery',
];

export const TERMINAL_STATUSES: OrderStatus[] = ['cancelled', 'failed', 'completed'];

export function isOrderStatusTerminal(status: OrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function canAdminUpdateStatus(status: OrderStatus): boolean {
  return !isOrderStatusTerminal(status) && ADMIN_UPDATEABLE_STATUSES.includes(status);
}

export function canVendorUpdateStatus(status: OrderStatus): boolean {
  return !isOrderStatusTerminal(status) && VENDOR_EDITABLE_CURRENT_STATUSES.includes(status);
}

/**
 * BIZ-016 — a vendor only moves an order forward through its own steps.
 * Anything handed over to a driver, delivered or closed is read-only, and
 * a vendor can never rewind to a previous step. `confirmed` may jump directly
 * to `ready_for_delivery` (legacy behaviour) because that is still forward.
 */
export const VENDOR_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending_payment: [],
  confirmed: ['vendor_processing', 'ready_for_delivery'],
  vendor_processing: ['ready_for_delivery'],
  ready_for_delivery: [],
  assigned_to_driver: [],
  out_for_delivery: [],
  delivered: [],
  completed: [],
  cancelled: [],
  failed: [],
};

export function canVendorTransition(from: OrderStatus, to: OrderStatus): boolean {
  return (VENDOR_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

// ---------------------------------------------------------------------------
// Payment guard (BIZ-007) — a status move past `pending_payment` is only
// legitimate once the payment matching the order's model is actually `paid`.
// `orders.payment_status` does not exist in the current schema, so the
// authoritative `payment_status` is read from the `payments` table. For legacy
// orders with no `payment_model`, an explicit reconciliation attestation is
// required (and a paid payment must still exist server-side).
// ---------------------------------------------------------------------------

export interface OrderPaymentRow {
  payment_type?: string | null;
  status?: string | null;
}

export function getExpectedPaymentType(
  paymentModel: string | null | undefined
): 'deposit' | 'full_payment' | null {
  return paymentModel === 'deposit' || paymentModel === 'full_payment' ? paymentModel : null;
}

export function isPaidPaymentForModel(
  payments: readonly OrderPaymentRow[] | null | undefined,
  paymentModel: string | null | undefined
): boolean {
  const expected = getExpectedPaymentType(paymentModel);
  if (!expected || !payments) return false;
  return payments.some((payment) => payment.status === 'paid' && payment.payment_type === expected);
}

export function hasExplicitPaymentReconciliation(
  attestation: { payment_status?: unknown; payment_reconciliation_note?: unknown },
  payments: readonly OrderPaymentRow[] | null | undefined
): boolean {
  const note = typeof attestation.payment_reconciliation_note === 'string'
    ? attestation.payment_reconciliation_note.trim()
    : '';
  return attestation.payment_status === 'paid'
    && note.length > 0
    && (payments ?? []).some((payment) => payment.status === 'paid');
}

export function hasConfirmedPayment(
  payments: readonly OrderPaymentRow[] | null | undefined,
  paymentModel: string | null | undefined,
  attestation: { payment_status?: unknown; payment_reconciliation_note?: unknown } = {}
): boolean {
  if (isPaidPaymentForModel(payments, paymentModel)) return true;
  // The attestation is only accepted when the model-based check is impossible.
  if (getExpectedPaymentType(paymentModel) !== null) return false;
  return hasExplicitPaymentReconciliation(attestation, payments);
}

// ---------------------------------------------------------------------------
// Presentation — single source of truth for every status label/badge.
// Previously duplicated (inconsistently) across ~10 files, which made a
// `completed` order render as "En attente" on some pages.
// ---------------------------------------------------------------------------

export interface OrderStatusMeta {
  label: string;
  color: string;
}

const FALLBACK_META: OrderStatusMeta = { label: 'Statut inconnu', color: 'bg-gray-100 text-gray-700' };

const ORDER_STATUS_META: Record<string, OrderStatusMeta> = {
  pending_payment: { label: 'En attente de paiement', color: 'bg-yellow-100 text-yellow-700' },
  confirmed: { label: 'Confirmée', color: 'bg-green-100 text-green-700' },
  vendor_processing: { label: 'En préparation', color: 'bg-blue-100 text-blue-700' },
  ready_for_delivery: { label: 'Prête pour la livraison', color: 'bg-blue-100 text-blue-700' },
  assigned_to_driver: { label: 'Assignée à un livreur', color: 'bg-indigo-100 text-indigo-700' },
  out_for_delivery: { label: 'En cours de livraison', color: 'bg-indigo-100 text-indigo-700' },
  delivered: { label: 'Livrée', color: 'bg-green-100 text-green-700' },
  completed: { label: 'Terminée', color: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Annulée', color: 'bg-red-100 text-red-700' },
  failed: { label: 'Échouée', color: 'bg-red-100 text-red-700' },
};

export function getOrderStatusMeta(status: string | null | undefined): OrderStatusMeta {
  if (!status) return FALLBACK_META;
  return ORDER_STATUS_META[status] ?? FALLBACK_META;
}

export function getOrderStatusLabel(status: string | null | undefined): string {
  return getOrderStatusMeta(status).label;
}
