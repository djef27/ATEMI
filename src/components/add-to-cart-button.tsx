'use client';

import { useState, startTransition } from 'react';
import { useCart } from '@/hooks/use-cart';
import { useToast } from '@/components/toast-provider';
import { formatPrice } from '@/lib/utils';
import { ShoppingBag, ShoppingCart, Minus, Plus, Check } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

interface AddToCartButtonProps {
  product: {
    product_id: string;
    name: string;
    slug: string;
    image: string | null;
    selling_price: number;
    supplier_price: number;
    deposit_rate: number;
    deposit_amount: number;
    remaining_amount: number;
    quantity: number;
    stock: number;
    vendor_id: string;
    vendor_name: string;
    variant_id?: string | null;
    variant_label?: string | null;
  };
}

export default function AddToCartButton({ product }: AddToCartButtonProps) {
  const quantityId = useId();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const addItem = useCart((state) => state.addItem);
  const { showToast } = useToast();
  const addedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current);
  }, []);

  const handleAdd = () => {
    // Phase 4 §4.4: cart store update stays urgent (badge reacts at once);
    // the heavier feedback (toast + button state) is a transition so the
    // click paints promptly on throttled mobile CPUs.
    addItem({ ...product, quantity });
    startTransition(() => {
      setAdded(true);
      showToast(`${product.name} ajouté au panier`, 'success', <ShoppingCart className="w-5 h-5" />);
    });
    if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current);
    addedTimeoutRef.current = setTimeout(() => setAdded(false), 2000);
  };

  return (
    <div className="sticky bottom-3 z-30 space-y-4 rounded-[1.25rem] border border-atemi-sand bg-atemi-ivory/95 p-3 shadow-atemi-overlay backdrop-blur-sm lg:static lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none">
      <div className="flex items-center gap-4">
        <div role="group" className="flex items-center rounded-atemi-md border border-atemi-sand bg-white" aria-label="Choisir la quantité">
          <button
            type="button"
            onClick={() => setQuantity((current) => Math.max(1, current - 1))}
            className="rounded-atemi-sm p-3 text-atemi-muted hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest disabled:opacity-50"
            disabled={quantity <= 1}
            aria-label="Diminuer la quantité"
            aria-controls={quantityId}
          >
            <Minus className="w-4 h-4" />
          </button>
          <output id={quantityId} className="w-12 text-center font-medium text-atemi-charcoal" aria-live="polite">
            {quantity}
          </output>
          <button
            type="button"
            onClick={() => setQuantity((current) => Math.min(product.stock, current + 1))}
            className="rounded-atemi-sm p-3 text-atemi-muted hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest disabled:opacity-50"
            disabled={quantity >= product.stock}
            aria-label="Augmenter la quantité"
            aria-controls={quantityId}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <span className="text-sm text-atemi-muted">
          {quantity} × {formatPrice(product.selling_price)}
        </span>
      </div>

      <button
        type="button"
        onClick={handleAdd}
        disabled={product.stock <= 0}
        className={`min-h-12 w-full rounded-atemi-pill px-6 py-3 font-semibold transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${added ? 'atemi-added-pop' : ''} ${
          added
            ? 'bg-atemi-status-success text-white'
            : 'bg-atemi-forest text-white hover:bg-atemi-charcoal'
        }`}
      >
        {added ? (
          <>
            <Check className="w-5 h-5" />
            Ajouté au panier
          </>
        ) : (
          <>
            <ShoppingBag className="w-5 h-5" />
            Ajouter au panier
          </>
        )}
      </button>
    </div>
  );
}
