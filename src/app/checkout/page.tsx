'use client';

import CheckoutMinimal from '@/components/checkout/CheckoutMinimal';

export default function CheckoutPage() {
  // Le composant CheckoutMinimal récupère le panier et le devis via
  // useCart + /api/cart/quote, et crée la commande via /api/orders.
  return <CheckoutMinimal />;
}
