import { NextRequest, NextResponse } from 'next/server';
import { productVariantSchema } from '@/lib/validations';
import { withAdminAuth } from '@/lib/auth-helpers';

export const GET = withAdminAuth(async (request: NextRequest, { supabase, params }) => {
  const { id } = await params;
  const { data, error } = await supabase
    .from('product_variants')
    .select('*')
    .eq('product_id', id)
    .order('sort_order', { ascending: true });
  if (error) return NextResponse.json({ success: false, error: 'Table variantes indisponible' }, { status: 503 });
  return NextResponse.json({ success: true, data: data || [] });
});

export const POST = withAdminAuth(async (request: NextRequest, { supabase, params }) => {
  const { id } = await params;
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
  const { data, error } = await supabase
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
});
