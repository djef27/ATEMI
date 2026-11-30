'use client';

import { useState, useEffect, useCallback, useRef, useId } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { X, ShoppingBag, Minus, Plus, Check, Eye } from 'lucide-react';
import { useCart } from '@/hooks/use-cart';
import { useToast } from '@/components/toast-provider';
import { formatPrice } from '@/lib/utils';
import type { PublicProduct } from '@/types';

interface QuickViewModalProps {
  product: PublicProduct & { image_url?: string | null; supplier_price?: number };
  trigger?: React.ReactNode;
}

export default function QuickViewModal({ product, trigger }: QuickViewModalProps) {
  const dialogId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const addItem = useCart((state) => state.addItem);
  const { showToast } = useToast();
  const addedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => () => {
    if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (!open) return;

    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLElement>('[data-dialog-initial-focus]')?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  const handleAdd = () => {
    addItem({
      product_id: product.id,
      name: product.name,
      slug: product.slug,
      image: product.image_url || null,
      selling_price: product.selling_price,
      supplier_price: product.supplier_price || 0,
      deposit_rate: product.deposit_rate,
      deposit_amount: product.deposit_amount,
      remaining_amount: product.remaining_amount,
      quantity,
      stock: product.stock,
      vendor_id: product.vendor_id,
      vendor_name: product.vendor_name || '',
    });
    setAdded(true);
    showToast(`${product.name} ajouté au panier`, 'success', <ShoppingBag className="w-5 h-5" aria-hidden="true" />);
    if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current);
    addedTimeoutRef.current = setTimeout(() => setAdded(false), 2000);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        className="flex items-center gap-1.5 rounded-atemi-pill bg-white/90 px-3 py-2 text-xs font-medium text-[#1A1919] shadow-lg transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest motion-reduce:transition-none"
        aria-label={`Aperçu rapide de ${product.name}`}
      >
        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Aperçu rapide</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] overscroll-contain bg-black/50 flex items-center justify-center p-4"
          role="presentation"
          onClick={close}
          onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
        >
          <div
            ref={dialogRef}
            id={dialogId}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${dialogId}-title`}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return;
              const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
                'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
              );
              if (!focusable?.length) {
                event.preventDefault();
                return;
              }
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
              }
            }}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-atemi-lg border border-atemi-sand bg-atemi-ivory shadow-atemi-overlay"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-atemi-sand p-4">
              <h3 id={`${dialogId}-title`} className="font-atemiDisplay font-semibold text-atemi-charcoal">Aperçu rapide</h3>
              <button
                type="button"
                data-dialog-initial-focus
                onClick={close}
                aria-label="Fermer l’aperçu"
                className="rounded-atemi-md p-1.5 text-atemi-muted hover:bg-atemi-sand hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-0">
              <div className="relative aspect-square bg-atemi-sand">
                {product.image_url ? (
                  <Image
                    src={product.image_url}
                    alt={product.name}
                    fill
                    sizes="(max-width: 640px) 100vw, 50vw"
                    className="object-cover rounded-tl-2xl sm:rounded-bl-2xl"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-atemi-muted">
                    <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
              </div>

              <div className="p-6 flex flex-col">
                {product.vendor_name && (
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-atemi-muted">
                    {product.vendor_name}
                  </p>
                )}
                <h2 className="mb-3 line-clamp-2 font-atemiDisplay text-xl font-bold text-atemi-charcoal">
                  {product.name}
                </h2>

                <div className="mb-4">
                  <span className="text-2xl font-bold text-atemi-forest">
                    {formatPrice(product.selling_price)}
                  </span>
                </div>

                {product.stock > 0 ? (
                  <p className="mb-4 text-sm text-atemi-status-success">
                    En stock ({product.stock} disponible{product.stock > 1 ? 's' : ''})
                  </p>
                ) : (
                  <p className="mb-4 text-sm text-atemi-status-error">Rupture de stock</p>
                )}

                <div className="mt-auto space-y-3">
                  {product.stock > 0 && (
                    <div className="flex items-center gap-3">
                      <div role="group" className="flex items-center rounded-atemi-md border border-atemi-sand" aria-label="Choisir la quantité">
                        <button
                          type="button"
                          onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                          className="rounded-atemi-sm p-2 text-atemi-muted hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest disabled:opacity-50"
                          disabled={quantity <= 1}
                          aria-label="Diminuer la quantité"
                        >
                          <Minus className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <output className="w-10 text-center text-sm font-medium text-atemi-charcoal" aria-live="polite">{quantity}</output>
                        <button
                          type="button"
                          onClick={() => setQuantity((current) => Math.min(product.stock, current + 1))}
                          className="rounded-atemi-sm p-2 text-atemi-muted hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest disabled:opacity-50"
                          disabled={quantity >= product.stock}
                          aria-label="Augmenter la quantité"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={handleAdd}
                        disabled={product.stock <= 0}
                        className={`flex-1 rounded-atemi-md px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2 flex items-center justify-center gap-2 ${
                          added
                            ? 'bg-atemi-status-success text-white'
                            : 'bg-atemi-forest text-white hover:bg-atemi-charcoal'
                        }`}
                      >
                        {added ? (
                          <>
                            <Check className="w-4 h-4" aria-hidden="true" />
                            Ajouté
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                            Ajouter au panier
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  <Link
                    href={`/products/${product.slug}`}
                    onClick={close}
                    className="block w-full rounded-atemi-md py-2.5 text-center text-sm font-semibold text-atemi-forest transition-colors hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                  >
                    Voir la fiche complète →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
