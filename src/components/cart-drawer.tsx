'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem } from '@/types';
import { formatPrice } from '@/lib/utils';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  onClose: () => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

export default function CartDrawer({
  open,
  items,
  itemCount,
  subtotal,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  returnFocusRef,
}: CartDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const returnFocusTarget = returnFocusRef?.current;
    const previousOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (scrollBarWidth > 0) document.body.style.paddingRight = `${scrollBarWidth}px`;

    panelRef.current?.querySelector<HTMLElement>('[data-cart-initial-focus]')?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      document.removeEventListener('keydown', onKeyDown);
      returnFocusTarget?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  if (!open) return null;

  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
    if (focusable.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!panel.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <div
        data-testid="cart-drawer-backdrop"
        className="atemi-backdrop-in fixed inset-0 z-[70] bg-atemi-charcoal/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        tabIndex={-1}
        onKeyDown={trapFocus}
        className="atemi-drawer-in fixed inset-y-0 right-0 z-[80] flex w-full max-w-md flex-col border-l border-atemi-sand bg-atemi-ivory shadow-atemi-overlay"
      >
        <div className="flex items-center justify-between border-b border-atemi-sand px-5 py-4">
          <div>
            <h2 id="cart-drawer-title" className="font-atemiDisplay text-xl font-semibold text-atemi-charcoal">
              Panier
            </h2>
            <p className="text-sm text-atemi-muted">
              {itemCount} article{itemCount > 1 ? 's' : ''}
            </p>
          </div>
          <button
            type="button"
            data-cart-initial-focus
            onClick={onClose}
            className="rounded-atemi-md p-2.5 text-atemi-muted transition-colors hover:bg-atemi-sand/60 hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
            aria-label="Fermer le panier"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-atemi-sand/60 text-atemi-terracotta-text">
              <ShoppingBag className="size-6" aria-hidden="true" />
            </span>
            <p className="font-atemiSerif text-xl text-atemi-charcoal">Votre panier est vide</p>
            <p className="max-w-xs text-sm leading-6 text-atemi-muted">
              Parcourez le catalogue et ajoutez les produits qui vous intéressent.
            </p>
            <Link
              href="/products"
              onClick={onClose}
              className="inline-flex min-h-11 items-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-5 py-3 text-sm font-semibold text-atemi-ivory transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
            >
              Voir le catalogue
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 divide-y divide-atemi-sand/70 overflow-y-auto overscroll-contain px-5 pb-safe">
              {items.map((item) => {
                const imageSrc = item.image || '/images/placeholders/product.svg';
                return (
                  <article key={item.product_id} className="flex gap-4 py-4">
                    <Link
                      href={`/products/${item.slug}`}
                      onClick={onClose}
                      className="relative size-20 shrink-0 overflow-hidden rounded-atemi-lg bg-atemi-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/50"
                      aria-label={`Voir ${item.name}`}
                    >
                      <Image
                        src={imageSrc}
                        alt={item.name}
                        fill
                        unoptimized={imageSrc.toLowerCase().endsWith('.svg')}
                        sizes="80px"
                        className="object-cover"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="line-clamp-2 text-sm font-semibold text-atemi-charcoal">
                            <Link
                              href={`/products/${item.slug}`}
                              onClick={onClose}
                              className="transition-colors hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                            >
                              {item.name}
                            </Link>
                          </h3>
                          <p className="mt-1 text-xs text-atemi-muted">{formatPrice(item.selling_price)} l’unité</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold text-atemi-charcoal">
                          {formatPrice(item.selling_price * item.quantity)}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-atemi-pill border border-atemi-sand bg-white p-1">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.product_id, item.quantity - 1)}
                            disabled={item.quantity <= 1}
                            className="flex size-8 items-center justify-center rounded-full text-atemi-muted transition-colors hover:bg-atemi-sand/50 hover:text-atemi-charcoal disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                            aria-label={`Diminuer la quantité de ${item.name}`}
                          >
                            <Minus className="size-3.5" aria-hidden="true" />
                          </button>
                          <output className="min-w-8 text-center text-sm font-semibold text-atemi-charcoal" aria-live="polite">
                            <span key={item.quantity} className="atemi-qty-pop">{item.quantity}</span>
                          </output>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.product_id, item.quantity + 1)}
                            disabled={item.quantity >= item.stock}
                            className="flex size-8 items-center justify-center rounded-full text-atemi-muted transition-colors hover:bg-atemi-sand/50 hover:text-atemi-charcoal disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                            aria-label={`Augmenter la quantité de ${item.name}`}
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.product_id)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-atemi-pill px-2.5 py-2 text-sm text-atemi-muted transition-colors hover:bg-atemi-sand/50 hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                          aria-label={`Retirer ${item.name} du panier`}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                          Retirer
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="border-t border-atemi-sand bg-white px-5 py-5 pb-safe">
              <div className="flex items-center justify-between text-sm">
                <span className="text-atemi-muted">Sous-total produits</span>
                <span className="text-base font-semibold text-atemi-charcoal">{formatPrice(subtotal)}</span>
              </div>
              <p className="mt-2 text-xs leading-5 text-atemi-muted">
                Les frais de livraison sont calculés à l’étape suivante selon votre destination.
              </p>
              <div className="mt-4 grid gap-2">
                <Link
                  href="/checkout"
                  onClick={onClose}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-5 py-3 text-center font-semibold text-atemi-ivory transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                >
                  Passer la commande
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/cart"
                  onClick={onClose}
                  className="flex min-h-11 w-full items-center justify-center rounded-atemi-pill border border-atemi-sand bg-white px-5 py-3 text-center text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                >
                  Voir le panier complet
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
