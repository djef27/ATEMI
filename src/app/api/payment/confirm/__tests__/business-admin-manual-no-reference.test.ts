/** @jest-environment node */

import { NextRequest } from 'next/server';

const rpcMock = jest.fn();
const storeIdempotencyResponseMock = jest.fn();

const paymentRow = {
  id: '550e8400-e29b-41d4-a716-446655440010',
  order_id: '550e8400-e29b-41d4-a716-446655440011',
  payment_type: 'full_payment',
  amount: 10_000,
  currency: 'XOF',
  status: 'pending',
};

const orderRow = {
  id: paymentRow.order_id,
  order_number: 'ATM-BIZ006',
  status: 'pending_payment',
  deposit_amount: 10_000,
  total_amount: 10_000,
  delivery_balance: 0,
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
jest.mock('@/lib/payment/dispatch', () => ({ dispatchPaymentActions: jest.fn(async () => undefined) }));
jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0 })),
  RATE_LIMIT_CONFIGS: { paymentConfirm: { max: 10 } },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/idempotency', () => ({
  checkIdempotencyKey: jest.fn(async () => ({ isNew: true })),
  storeIdempotencyResponse: storeIdempotencyResponseMock,
  generateRequestHash: jest.fn(() => 'hash'),
  getIdempotencyKey: jest.fn(() => 'pay:confirm:biz006'),
}));

describe('BIZ-006 — API accepts admin_manual without a client reference', () => {
  it('generates the audit reference server-side for a full_payment confirmation', async () => {
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => undefined);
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

    try {
      const { POST } = await import('../route');
      const request = new NextRequest('http://localhost/api/payment/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          payment_id: paymentRow.id,
          payment_method: 'admin_manual',
          reason: 'Virement reçu et vérifié',
        }),
      });

      const response = await POST(request);

      expect(response.status).toBe(200);
      expect(rpcMock).toHaveBeenCalledTimes(1);
      expect(rpcMock.mock.calls[0][1].p_transaction_reference).toMatch(/^MANUAL-/);
      expect(storeIdempotencyResponseMock).toHaveBeenCalled();
    } finally {
      infoSpy.mockRestore();
    }
  });
});
