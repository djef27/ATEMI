/** @jest-environment node */

import { NextRequest } from 'next/server';
import {
  VENDOR_UPDATEABLE_STATUSES,
  canVendorTransition,
} from '@/lib/order-status';
import { PATCH as patchVendorOrder } from '@/app/api/vendor/orders/[id]/route';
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

const orderId = '550e8400-e29b-41d4-a716-446655440002';

function setup(status: string) {
  const updateValues: Array<Record<string, unknown>> = [];
  const order = {
    id: orderId,
    order_number: 'ATM-BIZ016',
    status,
    vendor_id: null,
    payment_model: 'deposit',
  };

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
            eq: jest.fn(async () => ({
              data: [{ payment_type: 'deposit', status: 'paid' }],
              error: null,
            })),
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

function patch(status: string) {
  return patchVendorOrder(
    new NextRequest(`http://localhost/api/vendor/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id: orderId }) }
  );
}

describe('BIZ-016 — explicit vendor transitions', () => {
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

  it('only allows forward vendor steps', () => {
    expect(canVendorTransition('confirmed', 'vendor_processing')).toBe(true);
    expect(canVendorTransition('confirmed', 'ready_for_delivery')).toBe(true);
    expect(canVendorTransition('vendor_processing', 'ready_for_delivery')).toBe(true);

    expect(canVendorTransition('delivered', 'vendor_processing')).toBe(false);
    expect(canVendorTransition('ready_for_delivery', 'vendor_processing')).toBe(false);
    expect(canVendorTransition('vendor_processing', 'confirmed')).toBe(false);
    expect(canVendorTransition('out_for_delivery', 'vendor_processing')).toBe(false);
    expect(canVendorTransition('completed', 'vendor_processing')).toBe(false);
  });

  it('keeps the compatibility list of vendor-updateable statuses', () => {
    expect(VENDOR_UPDATEABLE_STATUSES).toEqual(['vendor_processing', 'ready_for_delivery']);
    expect(canVendorTransition('confirmed', 'cancelled')).toBe(false);
  });

  it('rejects delivered -> vendor_processing with 409 in the vendor API', async () => {
    const { updateValues } = setup('delivered');

    const response = await patch('vendor_processing');
    const json = await response.json();

    expect(response.status).toBe(409);
    expect(json.error).toMatch(/transition|rétrograd/i);
    expect(updateValues).toHaveLength(0);
  });

  it('still allows confirmed -> vendor_processing for a paid order', async () => {
    const { updateValues } = setup('confirmed');

    const response = await patch('vendor_processing');

    expect(response.status).toBe(200);
    expect(updateValues).toEqual([expect.objectContaining({ status: 'vendor_processing' })]);
  });
});
