/** @jest-environment node */

import { NextRequest } from 'next/server';
import { PATCH } from '../route';

let mockSupabase: any;

jest.mock('@/lib/auth-helpers', () => ({
  withAdminAuth: (handler: any) => async (request: any, ctx: any) =>
    handler(request, {
      supabase: mockSupabase,
      userId: 'admin-1',
      params: ctx.params,
    }),
}));

jest.mock('@/lib/email', () => ({
  sendEmail: jest.fn(async () => undefined),
  orderStatusEmail: jest.fn(() => ({ subject: 'Statut', html: '<p>Statut</p>' })),
}));

const orderId = '550e8400-e29b-41d4-a716-446655440001';

const baseOrder = {
  id: orderId,
  order_number: 'ATM-BIZ007',
  status: 'pending_payment',
  tracking_token: 'token',
  customer_email: null,
  customer_name: 'Client Test',
  payment_model: 'full_payment',
};

function setup(order: Record<string, unknown>, payments: Array<Record<string, unknown>>) {
  const updateValues: Array<Record<string, unknown>> = [];

  mockSupabase = {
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

      if (table === 'order_items') {
        return {
          select: jest.fn(() => ({
            eq: jest.fn(async () => ({ data: [], error: null })),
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
    new NextRequest(`http://localhost/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: orderId }) }
  );
}

describe('BIZ-007 — admin status changes require a paid payment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 409 when an unpaid full_payment order is moved to confirmed', async () => {
    const { updateValues } = setup(baseOrder, [
      { payment_type: 'full_payment', status: 'pending' },
    ]);

    const response = await patch({ status: 'confirmed' });
    const json = await response.json();

    expect(response.status).toBe(409);
    expect(json.success).toBe(false);
    expect(json.error).toMatch(/paiement/i);
    expect(json.error).toMatch(/paid/i);
    expect(updateValues).toHaveLength(0);
  });

  it('allows the same transition once the matching payment is paid', async () => {
    const { updateValues } = setup(baseOrder, [
      { payment_type: 'full_payment', status: 'paid' },
    ]);

    const response = await patch({ status: 'confirmed' });

    expect(response.status).toBe(200);
    expect(updateValues).toEqual([expect.objectContaining({ status: 'confirmed' })]);
  });

  it('uses payment_model to require the right payment type for deposit orders', async () => {
    const { updateValues } = setup(
      { ...baseOrder, payment_model: 'deposit' },
      [
        { payment_type: 'delivery_balance', status: 'paid' },
        { payment_type: 'deposit', status: 'pending' },
      ]
    );

    const response = await patch({ status: 'vendor_processing' });

    expect(response.status).toBe(409);
    expect(updateValues).toHaveLength(0);
  });

  it('preserves the unpaid pending_payment -> cancelled terminal transition', async () => {
    const { updateValues } = setup(baseOrder, [
      { payment_type: 'full_payment', status: 'pending' },
    ]);

    const response = await patch({ status: 'cancelled' });

    expect(response.status).toBe(200);
    expect(updateValues).toEqual([expect.objectContaining({ status: 'cancelled' })]);
  });

  it('requires an explicit reconciliation when payment_model is unavailable', async () => {
    const legacyOrder = { ...baseOrder, payment_model: null };
    const payments = [{ payment_type: 'deposit', status: 'paid' }];

    const withoutReconciliation = setup(legacyOrder, payments);
    const denied = await patch({ status: 'confirmed' });
    expect(denied.status).toBe(409);
    expect((await denied.json()).error).toMatch(/rapprochement/i);
    expect(withoutReconciliation.updateValues).toHaveLength(0);

    const withReconciliation = setup(legacyOrder, payments);
    const allowed = await patch({
      status: 'confirmed',
      payment_status: 'paid',
      payment_reconciliation_note: 'Rapprochement bancaire manuel vérifié',
    });
    expect(allowed.status).toBe(200);
    expect(withReconciliation.updateValues).toEqual([
      expect.objectContaining({ status: 'confirmed' }),
    ]);
  });
});
