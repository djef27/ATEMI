/** @jest-environment node */

import { NextRequest } from 'next/server';

const PRODUCT_A = '550e8400-e29b-41d4-a716-446655440002';
const PRODUCT_B = '550e8400-e29b-41d4-a716-446655440003';
const ZONE_ID = '550e8400-e29b-41d4-a716-446655440004';

const mockProductRows: Array<{
  id: string;
  name: string;
  selling_price: number;
  stock: number;
  status: string;
}> = [
  { id: PRODUCT_A, name: 'Produit A', selling_price: 5000, stock: 5, status: 'active' },
  { id: PRODUCT_B, name: 'Produit B', selling_price: 3000, stock: 10, status: 'active' },
];

const mockZoneRows = [{
  id: ZONE_ID,
  city: 'Cotonou',
  zone_name: 'Centre-Ville',
  delivery_fee: 1500,
  is_active: true,
  is_available: true,
  country: 'BJ',
}];

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(() => ({
    from: jest.fn((table: string) => {
      const builder: Record<string, unknown> = {};
      const chainable = () => builder;
      builder.select = chainable;
      builder.in = chainable;
      builder.is = chainable;
      builder.eq = chainable;
      builder.order = chainable;
      builder.maybeSingle = jest.fn(async () => ({
        data: table === 'delivery_zones' ? mockZoneRows[0] : null,
        error: null,
      }));
      builder.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve({
          data: table === 'products' ? mockProductRows : mockZoneRows,
          error: null,
        }).then(resolve);
      return builder;
    }),
  })),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 9, retryAfterMs: 0, reason: 'ok' })),
  RATE_LIMIT_CONFIGS: { general: {} },
}));
jest.mock('@/lib/api-rate-limit', () => ({ rateLimitResponse: jest.fn(() => null) }));
jest.mock('@/lib/request', () => ({ getClientIp: jest.fn(() => '203.0.113.8') }));

const postQuote = (body: unknown) =>
  new NextRequest('http://localhost/api/cart/quote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('BIZ-002 / PAY-007 — devis panier autoritatif', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProductRows.splice(0, mockProductRows.length,
      { id: PRODUCT_A, name: 'Produit A', selling_price: 5000, stock: 5, status: 'active' },
      { id: PRODUCT_B, name: 'Produit B', selling_price: 3000, stock: 10, status: 'active' }
    );
  });

  it('calcule le devis à partir des prix DB et jamais du panier client', async () => {
    const { POST } = await import('@/app/api/cart/quote/route');
    const response = await POST(postQuote({
      items: [{ product_id: PRODUCT_A, quantity: 2 }],
      delivery_required: false,
    }));

    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.data).toMatchObject({
      subtotal: 10000,
      delivery_fee: 0,
      total: 10000,
      currency: 'XOF',
      payment_model: 'full_payment',
      deposit_rate: 100,
      remaining_amount: 0,
      stock_changed: false,
    });
    expect(result.data.items[0]).toMatchObject({
      product_id: PRODUCT_A,
      unit_price: 5000,
      quantity: 2,
      line_total: 10000,
    });
    expect(Number.isNaN(new Date(result.data.quoted_at).getTime())).toBe(false);
  });

  it('rejette tout prix ou montant envoyé par le client', async () => {
    const { POST } = await import('@/app/api/cart/quote/route');
    const response = await POST(postQuote({
      items: [{ product_id: PRODUCT_A, quantity: 1, selling_price: 1, price: 1 }],
      delivery_required: false,
      amount: 1,
      subtotal: 1,
      total: 1,
    }));

    expect(response.status).toBe(400);
    const result = await response.json();
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/prix/i);
  });

  it('utilise les frais de livraison enregistrés pour la zone sélectionnée', async () => {
    const { POST } = await import('@/app/api/cart/quote/route');
    const response = await POST(postQuote({
      items: [{ product_id: PRODUCT_A, quantity: 1 }],
      delivery_required: true,
      delivery_zone_id: ZONE_ID,
      country: 'BJ',
      city: 'Cotonou',
    }));

    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.data.delivery_fee).toBe(1500);
    expect(result.data.total).toBe(6500);
  });

  it('signale une modification de stock depuis l’ajout au panier', async () => {
    mockProductRows[0].stock = 1;
    const { POST } = await import('@/app/api/cart/quote/route');
    const response = await POST(postQuote({
      items: [{ product_id: PRODUCT_A, quantity: 2 }],
      delivery_required: false,
    }));

    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.data.stock_changed).toBe(true);
    expect(result.data.stock_issues).toEqual([
      expect.objectContaining({ product_id: PRODUCT_A, requested: 2, available: 1 }),
    ]);
    expect(result.data.warnings.join(' ')).toMatch(/stock/i);
  });

  it('expose aussi un GET avec la même validation strict des champs', async () => {
    const { GET } = await import('@/app/api/cart/quote/route');
    const query = new URLSearchParams({
      items: JSON.stringify([{ product_id: PRODUCT_B, quantity: 2 }]),
      delivery_required: 'false',
    });
    const response = await GET(new NextRequest(`http://localhost/api/cart/quote?${query}`));

    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.data.subtotal).toBe(6000);
    expect(result.data.total).toBe(6000);
  });
});
