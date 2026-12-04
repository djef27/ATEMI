'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useCart } from '@/hooks/use-cart';
import { useHydratedCart } from '@/stores/cart';
import CartItemRow from '@/components/cart-item-row';
import Breadcrumbs from '@/components/breadcrumbs';
import { ArrowLeft, Loader2, Trash2 } from 'lucide-react';
import { formatPrice } from '@/lib/utils';

export default function CartPage() {
  const { items: cartItems, itemCount, hydrated } = useHydratedCart();
  const { getSubtotal, clearCart } = useCart();
  const [retryCount, setRetryCount] = useState(0);
  const { subtotal, totalError } = useMemo(() => {
    try {
      if (!Array.isArray(cartItems)) {
        throw new Error('Panier invalide');
      }
      // Le compteur de tentative force le recalcul sans modifier le montant.
      void retryCount;
      return { subtotal: getSubtotal(), totalError: false };
    } catch {
      return { subtotal: 0, totalError: true };
    }
  }, [getSubtotal, cartItems, retryCount]);

  if (!hydrated) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-atemi-ivory">
        <div role="status" aria-live="polite" className="flex items-center justify-center">
          <Loader2 className="size-8 animate-spin text-atemi-charcoal" aria-hidden="true" />
          <span className="sr-only">Chargement du panier…</span>
        </div>
      </main>
    );
  }

  if (cartItems.length === 0) {
    return (
      <main className="min-h-screen bg-atemi-ivory font-atemiBody">
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
          <Breadcrumbs items={[{ label: 'Panier' }]} />
        </div>
        <section role="status" aria-live="polite" className="mx-auto max-w-7xl px-4 pb-16 pt-2 sm:px-6">
          <div className="grid items-center gap-8 overflow-hidden rounded-atemi-xl border border-atemi-sand/70 bg-white shadow-atemi-card lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
            <div className="relative min-h-[220px] bg-atemi-sand/45 sm:min-h-[320px] lg:min-h-[420px]">
              <Image
                src="/images/editorial/empty-cart.svg"
                alt="Illustration d’un panier vide"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 45vw"
                className="object-cover"
              />
            </div>
            <div className="px-6 py-10 sm:px-10 sm:py-12">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-atemi-terracotta-text">
                Votre sélection
              </p>
              <h1 className="mt-3 font-atemiDisplay text-3xl font-semibold tracking-tight text-atemi-charcoal sm:text-4xl">
                Votre panier est vide
              </h1>
              <p className="mt-3 max-w-md text-sm leading-7 text-atemi-muted sm:text-base">
                Parcourez le catalogue et découvrez les créations de nos vendeurs. Vos pièces préférées vous attendent.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/products"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-6 py-3 font-semibold text-atemi-ivory transition-colors hover:bg-atemi-charcoal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Voir le catalogue
                </Link>
                <Link
                  href="/"
                  className="inline-flex min-h-12 items-center justify-center rounded-atemi-pill border border-atemi-sand bg-white px-6 py-3 font-medium text-atemi-charcoal transition-colors hover:bg-atemi-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                >
                  Découvrir Atémi
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (totalError) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-atemi-ivory px-4">
        <div role="alert" className="max-w-md rounded-atemi-xl border border-atemi-sand bg-white p-8 text-center shadow-atemi-card">
          <h1 className="mb-3 font-atemiDisplay text-2xl font-semibold text-atemi-charcoal">
            Impossible d’afficher le panier
          </h1>
          <p className="mb-6 text-sm text-atemi-muted">
            Les articles du panier n’ont pas pu être calculés. Veuillez réessayer.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="inline-flex min-h-12 items-center justify-center rounded-atemi-pill bg-atemi-charcoal px-6 py-3 font-semibold text-atemi-ivory transition-colors hover:bg-atemi-charcoal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
            >
              Réessayer
            </button>
            <Link
              href="/products"
              className="inline-flex min-h-12 items-center justify-center rounded-atemi-pill border border-atemi-sand bg-white px-6 py-3 font-medium text-atemi-charcoal transition-colors hover:bg-atemi-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
            >
              Voir le catalogue
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-atemi-ivory font-atemiBody">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        <Breadcrumbs items={[{ label: 'Panier' }]} />
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-atemi-terracotta-text">
              Votre sélection
            </p>
            <h1 className="mt-2 font-atemiDisplay text-3xl font-semibold tracking-tight text-atemi-charcoal sm:text-4xl">
              Panier <span className="text-atemi-muted">({itemCount} article{itemCount > 1 ? 's' : ''})</span>
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Voulez-vous vraiment vider votre panier ?')) clearCart();
            }}
            className="inline-flex min-h-10 items-center gap-2 rounded-atemi-pill border border-atemi-sand bg-white px-4 py-2 text-sm text-atemi-muted transition-colors hover:border-atemi-terracotta/40 hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Vider le panier
          </button>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl items-start gap-6 px-4 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(19rem,0.8fr)] lg:gap-8">
        <section aria-label="Articles du panier" className="overflow-hidden rounded-atemi-xl border border-atemi-sand/70 bg-white shadow-atemi-card">
          <div className="divide-y divide-atemi-sand/60">
            {cartItems.map((item) => (
              <CartItemRow key={item.product_id} item={item} />
            ))}
          </div>
        </section>

        <aside className="lg:sticky lg:top-24" aria-label="Résumé du panier">
          <div className="rounded-atemi-xl border border-atemi-sand bg-atemi-sand/45 p-5 shadow-atemi-card sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-atemi-terracotta-text">
              En un regard
            </p>
            <h2 className="mb-6 mt-1 font-atemiDisplay text-xl font-semibold text-atemi-charcoal">Résumé</h2>

            <div className="space-y-4 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-atemi-muted">Sous-total produits</span>
                <span className="font-medium text-atemi-charcoal">{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-atemi-muted">Frais de livraison</span>
                <span className="text-right text-atemi-muted">Calculés à l’étape suivante</span>
              </div>
              <div className="flex justify-between gap-4 border-t border-atemi-sand pt-4">
                <span className="font-semibold text-atemi-charcoal">Sous-total produits (hors livraison)</span>
                <span className="text-lg font-bold text-atemi-charcoal">{formatPrice(subtotal)}</span>
              </div>
            </div>

            <p className="mt-4 text-xs leading-5 text-atemi-muted">
              Le montant exact de la livraison dépend de votre destination et sera confirmé avant le paiement.
            </p>

            <div className="mt-6 space-y-3">
              <Link
                href="/checkout"
                className="flex min-h-12 w-full items-center justify-center rounded-atemi-pill bg-atemi-charcoal px-5 py-3.5 text-center font-semibold text-atemi-ivory transition-colors hover:bg-atemi-charcoal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
              >
                Passer la commande
              </Link>
              <Link
                href="/products"
                className="flex min-h-11 w-full items-center justify-center rounded-atemi-pill border border-atemi-sand bg-white px-5 py-3 text-center font-medium text-atemi-charcoal transition-colors hover:bg-atemi-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
              >
                Continuer les achats
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
