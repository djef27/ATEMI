import { randomUUID } from 'crypto';
import { z } from 'zod';
import { paymentConfirmSchema } from '@/lib/validations';

/**
 * Stricter schema for the admin-only confirmation route.
 *
 * `paymentConfirmSchema` is shared with other callers, so the admin-specific
 * `reason` requirement lives here (Zod refinement) instead of weakening or
 * replacing the shared schema.
 */
export const adminManualConfirmSchema = paymentConfirmSchema.extend({
  reason: z
    .string()
    .trim()
    .min(1, 'Une raison est obligatoire pour une confirmation manuelle')
    .max(500, 'reason trop longue')
    .optional(),
}).superRefine((value, context) => {
  if (value.payment_method === 'admin_manual' && !value.reason) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['reason'],
      message: 'Une raison est obligatoire pour une confirmation manuelle',
    });
  }
});

export type AdminManualConfirmInput = z.infer<typeof adminManualConfirmSchema>;

/** Server-generated reference: a client-supplied reference is never trusted. */
export function createAdminManualReference(date: Date = new Date()): string {
  const day = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `MANUAL-${day}-${randomUUID()}`;
}

/** Correlation identifier shared by all logs of a single decision. */
export function createCorrelationId(): string {
  return randomUUID();
}

export interface AdminManualAuditLog {
  event: 'PAYMENT_ADMIN_MANUAL_DECISION';
  correlationId: string;
  paymentId: string;
  decision: 'manual_confirmation_requested';
  reasonLength: number;
  adminId?: string;
}

/**
 * Build an audit record without the free-text reason or any customer PII.
 * Only the reason length is kept so an operator can see that a reason existed.
 */
export function buildAdminManualAuditLog(input: {
  correlationId: string;
  paymentId: string;
  decision: 'manual_confirmation_requested';
  reasonLength: number;
  adminId?: string;
}): AdminManualAuditLog {
  return {
    event: 'PAYMENT_ADMIN_MANUAL_DECISION',
    correlationId: input.correlationId,
    paymentId: input.paymentId,
    decision: input.decision,
    reasonLength: input.reasonLength,
    ...(input.adminId ? { adminId: input.adminId } : {}),
  };
}
