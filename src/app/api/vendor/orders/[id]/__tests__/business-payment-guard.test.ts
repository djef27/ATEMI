/** @jest-environment node */

import { NextRequest } from 'next/server';
import { PATCH } from '../route';
import { requireVendorAuth, isAllowedOrigin } from '@/lib/auth-helpers';
import { checkRateLimit } from '@/lib/rate-limit';

let mockSupabase: any;

jest.mock('@/lib/auth-helpers', () => ({
  requireVendorAuth: jest.fn(async () => ({
    vendorId: 'vendor-1',
    isAdmin: false,
    supabase: mockSupabase,
  })),
  isAllowedOrigin: jest.fn(() => true),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0 })),
  RATE_LIMIT_CONFIGS: { vendorProductMutation: { max: 20 } },
}));

const orderId = '550e8400-e29b-41d4-a716-446655440001';

const baseOrder = {
  id: orderId,
  order_number: 'ATM-BIZ007-V',
  status: 'confirmed',
  vendor_id: null,
  payment_model: 'deposit',
};

function setup(order: Record<string, unknown>, payments: Array<Record<string, unknown>>) {
  const updateValues: Array<Record<string, unknown>> = [];

  mockSupabase = {
    rpc: jest.fn(async () => ({ data: true, error: null })),
    from: jest.fn((table: string) => {
      if (table === 'orders') {
        return {
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(async () => ({ data: order, error: null })),
            })),
          })),
          update: jest.fn((values: Record<string, unknown>) => {
            updateValues.push(values);
            const chain: any = {};
            chain.eq = jest.fn(() => chain);
            chain.select = jest.fn(() => chain);
            chain.single = jest.fn(async () => ({
              data: { id: orderId, order_number: order.order_number, ...values },
              error: null,
            }));
            return chain;
          }),
        };
      }

      if (table === 'payments') {
        return {
          select: jest.fn(() => ({
            eq: jest.fn(async () => ({ data: payments, error: null })),
          })),
        };
      }

      if (table === 'order_status_history') {
        return { insert: jest.fn(async () => ({ error: null })) };
      }

      throw new Error(`Table inattendue: ${table}`);
    }),
  };

  return { updateValues };
}

function patch(body: Record<string, unknown>) {
  return PATCH(
    new NextRequest(`http://localhost/api/vendor/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: orderId }) }
  );
}

describe('BIZ-007 — vendor status changes require a paid payment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireVendorAuth as jest.Mock).mockImplementation(async () => ({
      vendorId: 'vendor-1',
      isAdmin: false,
      supabase: mockSupabase,
    }));
    (isAllowedOrigin as jest.Mock).mockReturnValue(true);
    (checkRateLimit as jest.Mock).mockResolvedValue({
      allowed: true,
      remaining: 9,
      retryAfterMs: 0,
    });
  });

  it('returns 409 when no paid payment exists even if status is not pending_payment', async () => {
    const { updateValues } = setup(baseOrder, [
      { payment_type: 'deposit', status: 'pending' },
    ]);

    const response = await patch({ status: 'vendor_processing' });
    const json = await response.json();

    expect(response.status).toBe(409);
    expect(json.error).toMatch(/paiement/i);
    expect(updateValues).toHaveLength(0);
  });

  it('allows a forward step once the matching payment is paid', async () => {
    const { updateValues } = setup(baseOrder, [
      { payment_type: 'deposit', status: 'paid' },
    ]);

    const response = await patch({ status: 'vendor_processing' });

    expect(response.status).toBe(200);
    expect(updateValues).toEqual([expect.objectContaining({ status: 'vendor_processing' })]);
  });

  it('requires explicit reconciliation for a legacy order with no payment_model', async () => {
    const legacyOrder = { ...baseOrder, payment_model: null };
    const payments = [{ payment_type: 'deposit', status: 'paid' }];

    setup(legacyOrder, payments);
    const denied = await patch({ status: 'vendor_processing' });
    expect(denied.status).toBe(409);
    expect((await denied.json()).error).toMatch(/rapprochement/i);

    setup(legacyOrder, payments);
    const allowed = await patch({
      status: 'vendor_processing',
      payment_status: 'paid',
      payment_reconciliation_note: 'Rapprochement manuel vérifié',
    });
    expect(allowed.status).toBe(200);
  });
});
