import { NextRequest, NextResponse } from 'next/server';
import { productVariantSchema } from '@/lib/validations';
import { requireVendorAuth, requireProductOwner, isAllowedOrigin } from '@/lib/auth-helpers';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!isAllowedOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Origine non autorisée' }, { status: 403 });
    }
    const auth = await requireVendorAuth(request);
    if ('error' in auth) return auth.error;
    const { id } = await params;
    const check = await requireProductOwner(auth.supabase, id, auth.vendorId, auth.isAdmin);
    if ('error' in check) return check.error;
    const { data, error } = await auth.supabase
      .from('product_variants')
      .select('*')
      .eq('product_id', id)
      .order('sort_order', { ascending: true });
    if (error) return NextResponse.json({ success: false, error: 'Table variantes indisponible' }, { status: 503 });
    return NextResponse.json({ success: true, data: data || [] });
  } catch {
    return NextResponse.json({ success: false, error: 'Erreur interne' }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!isAllowedOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Origine non autorisée' }, { status: 403 });
    }
    const auth = await requireVendorAuth(request);
    if ('error' in auth) return auth.error;
    const rl = await checkRateLimit(auth.vendorId, RATE_LIMIT_CONFIGS.vendorProductMutation);
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'Trop de requêtes' }, { status: 429 });
    }
    const { id } = await params;
    const check = await requireProductOwner(auth.supabase, id, auth.vendorId, auth.isAdmin);
    if ('error' in check) return check.error;

    let body: unknown;
    try { body = await request.json(); } catch {
      return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
    }
    const parsed = productVariantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Données invalides' },
        { status: 400 }
      );
    }
    const v = parsed.data;
    const { data, error } = await auth.supabase
      .from('product_variants')
      .insert({
        product_id: id,
        sku: v.sku || null,
        name: v.name,
        shade_label: v.shade_label || null,
        shade_hex: v.shade_hex || null,
        length_label: v.length_label || null,
        texture_label: v.texture_label || null,
        density_label: v.density_label || null,
        lace_type_label: v.lace_type_label || null,
        capacity_label: v.capacity_label || null,
        selling_price: v.selling_price,
        compare_at_price: v.compare_at_price ?? null,
        stock: v.stock,
        is_active: v.is_active,
        sort_order: v.sort_order,
      })
      .select()
      .single();
    if (error) {
      const duplicate = error.code === '23505';
      return NextResponse.json(
        { success: false, error: duplicate ? 'SKU déjà utilisé pour ce produit' : 'Création impossible (migration appliquée ?)' },
        { status: duplicate ? 409 : 503 }
      );
    }
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch {
    return NextResponse.json({ success: false, error: 'Erreur interne' }, { status: 500 });
  }
}
