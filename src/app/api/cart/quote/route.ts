import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { rateLimitResponse } from '@/lib/api-rate-limit';
import { getClientIp } from '@/lib/request';
import { normalizeCity } from '@/lib/delivery-zones';

/**
 * BIZ-002 / PAY-007 — devis panier autoritatif.
 *
 * Le client n'envoie QUE des identifiants et des quantités : tous les prix
 * (articles et livraison) sont relus dans la base côté serveur. Aucun montant
 * reçu du client n'est accepté ni répercuté dans le devis.
 */

const FULL_PAYMENT_RATE = 100;

const quoteItemSchema = z.object({
  product_id: z.string().uuid('product_id invalide'),
  quantity: z.number().int('quantité invalide').min(1, 'quantité minimale: 1').max(999, 'quantité maximale: 999'),
}).strict();

const cartQuoteSchema = z.object({
  items: z.array(quoteItemSchema).min(1, 'panier vide').max(50, 'trop d\'articles'),
  delivery_required: z.boolean().default(true),
  delivery_zone_id: z.string().uuid('zone invalide').nullable().optional(),
  country: z.string().trim().length(2, 'pays invalide').toUpperCase().optional(),
  city: z.string().trim().max(100, 'ville invalide').nullable().optional(),
}).strict();

type CartQuoteInput = z.infer<typeof cartQuoteSchema>;

interface ProductRow {
  id: string;
  name: string;
  selling_price: number | string;
  stock: number | string;
  status: string;
}

interface ZoneRow {
  id: string;
  city: string;
  zone_name: string;
  delivery_fee: number | string;
}

interface StockIssue {
  product_id: string;
  name: string;
  requested: number;
  available: number;
  reason: 'rupture' | 'indisponible' | 'introuvable';
}

const CLIENT_PRICE_FIELDS = new Set([
  'price', 'prix', 'selling_price', 'amount', 'montant', 'subtotal',
  'total', 'line_total', 'delivery_fee', 'deposit_amount', 'remaining_amount',
]);

function invalidQuote(error: z.ZodError) {
  const usesClientPrice = error.issues.some((issue) => {
    const keys = issue.code === 'unrecognized_keys'
      ? (issue as { keys?: string[] }).keys ?? []
      : issue.path.map(String);
    return keys.some((key) => CLIENT_PRICE_FIELDS.has(key));
  });

  return NextResponse.json(
    {
      success: false,
      error: usesClientPrice
        ? 'Prix client refusé : le devis est calculé à partir de la base de données.'
        : 'Panier invalide',
    },
    { status: 400 }
  );
}

async function buildQuote(request: NextRequest, input: CartQuoteInput) {
  const rl = await checkRateLimit(`cart-quote:${getClientIp(request)}`, RATE_LIMIT_CONFIGS.general);
  const rateLimited = rateLimitResponse(rl);
  if (rateLimited) return rateLimited;

  try {
    const supabase = createAdminSupabaseClient();
    const productIds = Array.from(new Set(input.items.map((item) => item.product_id)));
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name, selling_price, stock, status')
      .in('id', productIds)
      .is('deleted_at', null);

    if (productsError) {
      console.error('[CART_QUOTE] product lookup failed:', productsError.message);
      return NextResponse.json(
        { success: false, error: 'Impossible de calculer le devis' },
        { status: 500 }
      );
    }

    const byId = new Map((products || []).map((row) => [row.id, row as ProductRow]));
    const lines: Array<{
      product_id: string;
      name: string;
      unit_price: number;
      quantity: number;
      line_total: number;
      available_stock: number;
    }> = [];
    const stockIssues: StockIssue[] = [];
    const warnings: string[] = [];

    for (const item of input.items) {
      const product = byId.get(item.product_id);
      const productStatus = product?.status ?? null;
      if (!product || productStatus !== 'active') {
        const reason: StockIssue['reason'] = !product
          ? 'introuvable'
          : productStatus === 'out_of_stock' ? 'rupture' : 'indisponible';
        const name = product?.name || 'Produit indisponible';
        stockIssues.push({
          product_id: item.product_id,
          name,
          requested: item.quantity,
          available: product ? Number(product.stock) || 0 : 0,
          reason,
        });
        warnings.push(`${name} n'est plus disponible (${reason}).`);
        continue;
      }

      const unitPrice = Number(product.selling_price);
      const available = Number(product.stock);
      if (!Number.isSafeInteger(unitPrice) || unitPrice <= 0) {
        return NextResponse.json(
          { success: false, error: 'Prix produit invalide en base de données' },
          { status: 422 }
        );
      }

      lines.push({
        product_id: item.product_id,
        name: product.name,
        unit_price: unitPrice,
        quantity: item.quantity,
        line_total: unitPrice * item.quantity,
        available_stock: Number.isSafeInteger(available) ? available : 0,
      });

      // BIZ-003 (application): le panier local est une photographie ; on signale
      // toute différence de stock constatée au moment du devis.
      if (!Number.isSafeInteger(available) || available < item.quantity) {
        const effectiveAvailable = Number.isSafeInteger(available) ? available : 0;
        stockIssues.push({
          product_id: item.product_id,
          name: product.name,
          requested: item.quantity,
          available: effectiveAvailable,
          reason: 'rupture',
        });
        warnings.push(
          `${product.name} : ${item.quantity} demandé(s), ${effectiveAvailable} en stock.`
        );
      }
    }

    let deliveryFee = 0;
    let delivery: {
      required: boolean;
      zone_id: string | null;
      zone_name: string | null;
      city: string | null;
      country: string | null;
      fee: number;
    } = {
      required: input.delivery_required,
      zone_id: null,
      zone_name: null,
      city: input.city ?? null,
      country: input.country ?? null,
      fee: 0,
    };

    if (input.delivery_required) {
      if (input.delivery_zone_id) {
        const { data: zone, error: zoneError } = await supabase
          .from('delivery_zones')
          .select('id, city, zone_name, delivery_fee')
          .eq('id', input.delivery_zone_id)
          .eq('is_active', true)
          .eq('is_available', true)
          .maybeSingle();

        if (zoneError) {
          console.error('[CART_QUOTE] zone lookup failed:', zoneError.message);
          return NextResponse.json(
            { success: false, error: 'Impossible de vérifier la zone de livraison' },
            { status: 500 }
          );
        }
        if (!zone) {
          return NextResponse.json(
            { success: false, error: 'Zone de livraison invalide' },
            { status: 422 }
          );
        }
        deliveryFee = Number((zone as ZoneRow).delivery_fee);
        delivery = {
          ...delivery,
          zone_id: (zone as ZoneRow).id,
          zone_name: (zone as ZoneRow).zone_name,
          city: (zone as ZoneRow).city,
        };
      } else if (input.city?.trim()) {
        const { data: zones, error: zonesError } = await supabase
          .from('delivery_zones')
          .select('id, city, zone_name, delivery_fee')
          .eq('country', input.country || 'BJ')
          .eq('is_active', true)
          .eq('is_available', true);

        if (zonesError) {
          console.error('[CART_QUOTE] city zones lookup failed:', zonesError.message);
          return NextResponse.json(
            { success: false, error: 'Impossible de vérifier la zone de livraison' },
            { status: 500 }
          );
        }
        const normalizedCity = normalizeCity(input.city);
        const candidates = ((zones || []) as ZoneRow[])
          .filter((zone) => normalizeCity(zone.city) === normalizedCity);
        if (candidates.length === 0) {
          return NextResponse.json(
            { success: false, error: 'Aucune zone de livraison pour cette ville' },
            { status: 422 }
          );
        }
        const cheapest = candidates.reduce((best, zone) =>
          Number(zone.delivery_fee) < Number(best.delivery_fee) ? zone : best
        );
        deliveryFee = Number(cheapest.delivery_fee);
        delivery = {
          ...delivery,
          zone_id: cheapest.id,
          zone_name: cheapest.zone_name,
          city: cheapest.city,
        };
      } else {
        return NextResponse.json(
          { success: false, error: 'Zone de livraison requise' },
          { status: 422 }
        );
      }

      if (!Number.isSafeInteger(deliveryFee) || deliveryFee < 0) {
        return NextResponse.json(
          { success: false, error: 'Frais de livraison invalides en base de données' },
          { status: 422 }
        );
      }
      delivery = { ...delivery, fee: deliveryFee };
    }

    const subtotal = lines.reduce((sum, line) => sum + line.line_total, 0);
    const total = subtotal + deliveryFee;

    return NextResponse.json({
      success: true,
      data: {
        items: lines,
        subtotal,
        delivery,
        delivery_fee: deliveryFee,
        total,
        currency: 'XOF',
        payment_model: 'full_payment',
        deposit_rate: FULL_PAYMENT_RATE,
        deposit_amount: total,
        remaining_amount: 0,
        stock_changed: stockIssues.length > 0,
        stock_issues: stockIssues,
        warnings,
        quoted_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('[CART_QUOTE] Unexpected error:', error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { success: false, error: 'Erreur interne lors du calcul du devis' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
  }
  const parsed = cartQuoteSchema.safeParse(body);
  if (!parsed.success) return invalidQuote(parsed.error);
  return buildQuote(request, parsed.data);
}

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const rawItems = params.get('items');
  if (!rawItems) {
    return NextResponse.json({ success: false, error: 'Panier invalide' }, { status: 400 });
  }

  let items: unknown;
  try {
    items = JSON.parse(rawItems);
  } catch {
    return NextResponse.json({ success: false, error: 'Panier invalide' }, { status: 400 });
  }

  const parsed = cartQuoteSchema.safeParse({
    items,
    delivery_required: params.get('delivery_required') !== 'false',
    delivery_zone_id: params.get('delivery_zone_id') || null,
    country: params.get('country') || undefined,
    city: params.get('city') || undefined,
  });
  if (!parsed.success) return invalidQuote(parsed.error);
  return buildQuote(request, parsed.data);
}
