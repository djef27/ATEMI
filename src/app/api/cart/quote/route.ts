import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';
import { isSupportedCountry } from '@/lib/delivery-zones';
import { resolveDeliveryZone } from '@/lib/delivery-resolution';

/**
 * POST /api/cart/quote
 *
 * Server-side source of truth for cart totals: product prices come from the
 * `products` table and the delivery fee comes from the same resolution helper
 * used by POST /api/orders, so what the checkout displays is what is charged.
 *
 * Not financial (keyPrefix `rl:general:`): this endpoint only reads prices,
 * it never mutates stock or creates an order.
 */

const quoteSchema = z.object({
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1, 'Panier vide')
    .max(20, "Trop d'articles"),
  delivery_required: z.boolean().default(true),
  address: z.string().max(500).nullable().optional(),
  country: z.enum(['BJ', 'CI', 'TG']).default('BJ'),
});

export async function POST(request: NextRequest) {
  try {
    // 1. Rate limit (per IP)
    const rl = await checkRateLimit(`quote:${getClientIp(request)}`, RATE_LIMIT_CONFIGS.general);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'Trop de requêtes. Réessayez dans une minute.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.retryAfterMs / 1000)) } }
      );
    }

    // 2. Validate body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
    }

    const parsed = quoteSchema.safeParse(body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Données invalides';
      return NextResponse.json({ success: false, error: firstError }, { status: 400 });
    }
    const data = parsed.data;

    const supabase = createAdminSupabaseClient();

    // 3. Prices from the database (never from the client)
    const productIds = [...new Set(data.items.map((item) => item.product_id))];
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, selling_price')
      .in('id', productIds);

    if (productsError) {
      console.error('[CART_QUOTE_PRODUCTS_ERROR]', productsError.message, productsError.code);
      return NextResponse.json(
        { success: false, error: 'Impossible de calculer le total' },
        { status: 500 }
      );
    }

    const priceById = new Map(
      (products || []).map((product) => [product.id, Number(product.selling_price)])
    );
    const missing = productIds.filter((id) => !priceById.has(id));
    if (missing.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Certains articles de votre panier ne sont plus disponibles.',
          data: { missing_product_ids: missing },
        },
        { status: 400 }
      );
    }

    let subtotal = 0;
    for (const item of data.items) {
      subtotal += (priceById.get(item.product_id) || 0) * item.quantity;
    }

    // 4. Delivery fee via the shared resolver (same code path as /api/orders)
    let deliveryFee = 0;
    let deliveryZone: { id: string; city: string; zone_name: string; fee: number } | null = null;
    let deliveryResolved = true;
    let deliveryMessage: string | null = null;

    if (data.delivery_required) {
      if (!data.address || data.address.trim() === '') {
        deliveryResolved = false;
        deliveryMessage = 'Indiquez votre adresse (avec votre ville) pour calculer la livraison.';
      } else if (!isSupportedCountry(data.country)) {
        deliveryResolved = false;
        deliveryMessage = 'Pays de livraison non pris en charge.';
      } else {
        const { data: zoneRows, error: zoneError } = await supabase
          .from('delivery_zones')
          .select('id, country, city, zone_name, delivery_fee')
          .eq('country', data.country)
          .eq('is_active', true)
          .eq('is_available', true);

        if (zoneError) {
          console.error('[CART_QUOTE_ZONES_ERROR]', zoneError.message, zoneError.code);
          return NextResponse.json(
            { success: false, error: 'Impossible de calculer les frais de livraison' },
            { status: 500 }
          );
        }

        const resolution = resolveDeliveryZone({
          address: data.address,
          zones: zoneRows || [],
        });

        if (resolution.ok) {
          deliveryFee = Number(resolution.zone.delivery_fee) || 0;
          deliveryZone = {
            id: resolution.zone.id,
            city: resolution.city,
            zone_name: resolution.zone.zone_name,
            fee: deliveryFee,
          };
        } else {
          deliveryResolved = false;
          deliveryMessage = resolution.message;
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        currency: 'XOF',
        subtotal,
        delivery_fee: deliveryFee,
        total: subtotal + deliveryFee,
        delivery_required: data.delivery_required,
        delivery_resolved: deliveryResolved,
        delivery_zone: deliveryZone,
        delivery_message: deliveryMessage,
      },
    });
  } catch (error) {
    console.error('[CART_QUOTE_ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du calcul du total' },
      { status: 500 }
    );
  }
}
