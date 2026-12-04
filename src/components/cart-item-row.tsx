'use client';

import { useCart } from '@/hooks/use-cart';
import { Minus, Plus, Trash2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { CartItem } from '@/types';
import { formatPrice } from '@/lib/utils';

interface CartItemRowProps {
  item: CartItem;
}

export default function CartItemRow({ item }: CartItemRowProps) {
  const { updateQuantity, removeItem } = useCart();
  const productHref = `/products/${item.slug}`;
  const imageSrc = item.image || '/images/placeholders/product.svg';

  return (
    <article className="flex flex-col gap-5 p-4 sm:flex-row sm:gap-7 sm:p-6">
      <Link
        href={productHref}
        className="relative block aspect-[4/3] w-full shrink-0 overflow-hidden rounded-atemi-lg bg-atemi-sand/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/50 sm:aspect-[4/5] sm:w-40 lg:w-52"
        aria-label={`Voir ${item.name}`}
      >
        <Image
          src={imageSrc}
          alt={item.name}
          fill
          unoptimized={imageSrc.toLowerCase().endsWith('.svg')}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 160px, 208px"
          className="object-cover"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-atemi-terracotta-text">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-atemi-terracotta" />
              {item.vendor_name || 'Création Atémi'}
            </p>
            <h3 className="mt-1.5 font-atemiDisplay text-lg font-semibold leading-snug text-atemi-charcoal sm:text-xl">
              <Link href={productHref} className="transition-colors hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40">
                {item.name}
              </Link>
            </h3>
            <p className="mt-1.5 text-sm text-atemi-muted">
              {formatPrice(item.selling_price)} l’unité
            </p>
          </div>
          <p className="shrink-0 font-atemiDisplay text-lg font-semibold text-atemi-charcoal sm:text-xl">
            {formatPrice(item.selling_price * item.quantity)}
          </p>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-5">
          <div className="flex items-center rounded-atemi-pill border border-atemi-sand bg-atemi-ivory/60 p-1">
            <button
              type="button"
              onClick={() => updateQuantity(item.product_id, item.quantity - 1)}
              className="flex size-8 items-center justify-center rounded-full text-atemi-muted transition-colors hover:bg-white hover:text-atemi-charcoal disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
              disabled={item.quantity <= 1}
              aria-label={`Diminuer la quantité de ${item.name}`}
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-8 text-center text-sm font-semibold text-atemi-charcoal" aria-live="polite">
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => updateQuantity(item.product_id, item.quantity + 1)}
              className="flex size-8 items-center justify-center rounded-full text-atemi-muted transition-colors hover:bg-white hover:text-atemi-charcoal disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
              disabled={item.quantity >= item.stock}
              aria-label={`Augmenter la quantité de ${item.name}`}
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => removeItem(item.product_id)}
            className="inline-flex min-h-10 items-center gap-2 rounded-atemi-pill px-3 py-2 text-sm text-atemi-muted transition-colors hover:bg-atemi-sand/50 hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
            aria-label={`Retirer ${item.name} du panier`}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Retirer
          </button>
        </div>
      </div>
    </article>
  );
}
