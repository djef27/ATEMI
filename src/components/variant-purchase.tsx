'use client';

import { useMemo, useState } from 'react';
import AddToCartButton from './add-to-cart-button';
import { formatPrice } from '@/lib/utils';
import type { ProductVariant } from '@/types/database';

export interface VariantBaseProduct {
  product_id: string;
  name: string;
  slug: string;
  image: string | null;
  supplier_price: number;
  deposit_rate: number;
  vendor_id: string;
  vendor_name: string;
}

function variantSummary(v: ProductVariant): string {
  return [v.shade_label, v.length_label, v.texture_label, v.density_label, v.lace_type_label, v.capacity_label]
    .filter(Boolean)
    .join(' · ');
}

export default function VariantPurchase({
  base,
  variants,
}: {
  base: VariantBaseProduct;
  variants: ProductVariant[];
}) {
  const initialId = useMemo(() => {
    const inStock = variants.find((v) => v.stock > 0);
    return (inStock || variants[0])?.id || '';
  }, [variants]);
  const [selectedId, setSelectedId] = useState(initialId);
  const selected = variants.find((v) => v.id === selectedId) || variants[0];
  const summary = selected ? variantSummary(selected) : '';

  if (!selected) return null;

  const productForCart = {
    ...base,
    selling_price: selected.selling_price,
    deposit_amount: selected.selling_price,
    remaining_amount: 0,
    quantity: 1,
    stock: selected.stock,
    variant_id: selected.id,
    variant_label: selected.name,
  };

  return (
    <div>
      {variants.length > 1 && (
        <fieldset className="mb-5">
          <legend className="mb-2 text-sm font-semibold text-atemi-charcoal">
            Variante — <span className="font-medium text-atemi-muted">{selected.name}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((variant) => {
              const active = variant.id === selected.id;
              const label = variantSummary(variant) || variant.name;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedId(variant.id)}
                  aria-pressed={active}
                  aria-label={`${variant.name}${label !== variant.name ? ` (${label})` : ''}${variant.selling_price ? ` — ${formatPrice(variant.selling_price)}` : ''}`}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-atemi-pill border px-3.5 py-2 text-sm font-medium transition-[border-color,background-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest active:scale-[0.98] motion-reduce:transition-none ${
                    active
                      ? 'border-atemi-charcoal bg-atemi-charcoal text-atemi-ivory'
                      : 'border-atemi-sand bg-white text-atemi-charcoal hover:border-atemi-charcoal/50'
                  }`}
                >
                  {variant.shade_hex && (
                    <span
                      aria-hidden="true"
                      className="size-4 rounded-full border border-black/10 transition-transform duration-300 motion-reduce:transition-none"
                      style={{ backgroundColor: variant.shade_hex, transform: active ? 'scale(1.15)' : 'scale(1)' }}
                    />
                  )}
                  {variant.name}
                </button>
              );
            })}
          </div>
          {summary && summary !== selected.name && (
            <p className="mt-2 text-sm text-atemi-muted">{summary}</p>
          )}
        </fieldset>
      )}

      <div className="mb-4 flex flex-wrap items-baseline gap-x-3">
        <span className="text-sm text-atemi-muted">
          {selected.stock > 0 ? (
            <>
              Stock de cette variante : <span className="font-semibold text-atemi-status-success">{selected.stock}</span>
            </>
          ) : (
            <span className="font-semibold text-atemi-status-error">Variante en rupture de stock</span>
          )}
        </span>
        {selected.compare_at_price && selected.compare_at_price > selected.selling_price && (
          <span className="text-sm text-atemi-muted line-through">{formatPrice(selected.compare_at_price)}</span>
        )}
      </div>

      <AddToCartButton product={productForCart} />
    </div>
  );
}
