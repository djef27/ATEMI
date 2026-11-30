/** @jest-environment node */

import { NextRequest } from 'next/server';
import {
  adminManualConfirmSchema,
  buildAdminManualAuditLog,
  createAdminManualReference,
  createCorrelationId,
} from '@/lib/payment/admin-manual';

const rpcMock = jest.fn();
const storeIdempotencyResponseMock = jest.fn();
const paymentRow = {
  id: '00000000-0000-0000-0000-000000000001',
  order_id: '00000000-0000-0000-0000-000000000002',
  payment_type: 'deposit',
  amount: 5000,
  currency: 'XOF',
  status: 'pending',
};
const orderRow = {
  id: '00000000-0000-0000-0000-000000000002',
  order_number: 'ATM-TEST',
  status: 'pending_payment',
  deposit_amount: 5000,
  total_amount: 10000,
  delivery_balance: 5000,
};

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(() => ({
    rpc: rpcMock,
    from: jest.fn((table: string) => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(async () => ({
            data: table === 'payments' ? paymentRow : orderRow,
            error: null,
          })),
        })),
      })),
    })),
  })),
  createServerSupabaseClient: jest.fn(async () => ({
    auth: { getUser: jest.fn(async () => ({ data: { user: { id: 'admin-test' } }, error: null })) },
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(async () => ({ data: { role: 'admin', is_active: true }, error: null })),
        })),
      })),
    })),
  })),
}));

jest.mock('@/lib/auth-helpers', () => ({ isAllowedOrigin: jest.fn(() => true) }));
jest.mock('@/lib/payment/config', () => ({ validateServiceRoleKey: jest.fn() }));
jest.mock('@/lib/payment/dispatch', () => ({ dispatchPaymentActions: jest.fn(() => Promise.resolve()) }));
jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0, reason: 'ok' })),
  RATE_LIMIT_CONFIGS: { paymentConfirm: { max: 10 } },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/idempotency', () => ({
  checkIdempotencyKey: jest.fn(async () => ({ isNew: true })),
  storeIdempotencyResponse: storeIdempotencyResponseMock,
  generateRequestHash: jest.fn(() => 'hash'),
  getIdempotencyKey: jest.fn(() => 'pay:confirm:test'),
}));

describe('PAY-012 — admin_manual confirmations', () => {
  const validBase = {
    payment_id: '00000000-0000-0000-0000-000000000001',
    transaction_reference: 'CLIENT-ARBITRARY-REF',
    payment_method: 'admin_manual',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    rpcMock.mockResolvedValue({
      data: {
        already_processed: false,
        order_id: orderRow.id,
        order_number: orderRow.order_number,
        payment_status: 'paid',
        order_status: 'confirmed',
      },
      error: null,
    });
  });

  it('requires a non-empty reason through Zod for admin_manual', () => {
    expect(adminManualConfirmSchema.safeParse(validBase).success).toBe(false);
    expect(adminManualConfirmSchema.safeParse({ ...validBase, reason: '   ' }).success).toBe(false);
    const valid = adminManualConfirmSchema.safeParse({ ...validBase, reason: 'motif-confidentiel-abc' });
    expect(valid.success).toBe(true);
    if (valid.success) expect(valid.data.reason).toBe('motif-confidentiel-abc');
    expect(adminManualConfirmSchema.safeParse({
      payment_id: validBase.payment_id,
      payment_method: 'mobile_money',
    }).success).toBe(true);
  });

  it('generates audited server references and PII-free correlation logs', () => {
    const first = createAdminManualReference();
    const second = createAdminManualReference();
    expect(first).toMatch(/^MANUAL-\d{8}-[0-9a-f-]{36}$/i);
    expect(first).not.toBe(second);
    const correlationId = createCorrelationId();
    expect(correlationId).toMatch(/^[0-9a-f-]{36}$/i);
    const log = buildAdminManualAuditLog({
      correlationId,
      paymentId: validBase.payment_id,
      decision: 'manual_confirmation_requested',
      reasonLength: 'motif-confidentiel-abc'.length,
    });
    expect(log).toMatchObject({
      event: 'PAYMENT_ADMIN_MANUAL_DECISION',
      correlationId,
      paymentId: validBase.payment_id,
      decision: 'manual_confirmation_requested',
    });
    expect(JSON.stringify(log)).not.toContain('motif-confidentiel-abc');
    expect(JSON.stringify(log)).not.toMatch(/phone|email|customer/i);
  });

  it('rejects an admin_manual request with an empty reason before any RPC', async () => {
    const { POST } = await import('@/app/api/payment/confirm/route');
    const request = new NextRequest('http://localhost/api/payment/confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...validBase, reason: '   ' }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(storeIdempotencyResponseMock).not.toHaveBeenCalled();
  });

  it('ignores a client reference and confirms with a server-generated one', async () => {
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const { POST } = await import('@/app/api/payment/confirm/route');
      const request = new NextRequest('http://localhost/api/payment/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...validBase, reason: 'motif-confidentiel-abc' }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      expect(rpcMock).toHaveBeenCalledTimes(1);
      const reference = rpcMock.mock.calls[0]?.[1]?.p_transaction_reference;
      expect(typeof reference).toBe('string');
      expect(reference).toMatch(/^MANUAL-/);
      expect(reference).not.toContain('CLIENT-ARBITRARY-REF');

      const auditCall = infoSpy.mock.calls.find(
        (call) => call[0] === '[PAYMENT_ADMIN_MANUAL_DECISION]'
      );
      expect(auditCall).toBeDefined();
      expect(auditCall?.[1]).toMatchObject({ correlationId: expect.any(String) });
      expect(JSON.stringify(auditCall?.[1])).not.toContain('motif-confidentiel-abc');
    } finally {
      infoSpy.mockRestore();
    }
  });
});
