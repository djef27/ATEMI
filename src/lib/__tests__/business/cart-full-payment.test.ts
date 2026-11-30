import { normalizeCartItemsForFullPayment, useCart } from '@/stores/cart';
import type { CartItem } from '@/types';

const fullPaymentItem: CartItem = {
  product_id: 'prod-full-1',
  name: 'Produit intégral',
  slug: 'produit-integral',
  image: null,
  selling_price: 10000,
  supplier_price: 5000,
  deposit_rate: 100,
  deposit_amount: 10000,
  remaining_amount: 0,
  quantity: 2,
  stock: 10,
  vendor_id: 'vendor-1',
  vendor_name: 'Vendeur',
};

describe('BIZ-001/BIZ-002 — panier en paiement intégral', () => {
  beforeEach(() => {
    useCart.getState().clearCart();
  });

  it('calcule acompte = total et reste = 0 pour un article à 100 %', () => {
    useCart.getState().addItem(fullPaymentItem);
    expect(useCart.getState().getDeposit()).toBe(20000);
    expect(useCart.getState().getRemaining()).toBe(0);
    expect(useCart.getState().getDeposit() + useCart.getState().getRemaining()).toBe(
      useCart.getState().getSubtotal()
    );
  });

  it('normalise les articles persistés à 50 % lors de la réhydratation', () => {
    const legacy: CartItem = {
      ...fullPaymentItem,
      deposit_rate: 50,
      deposit_amount: 5000,
      remaining_amount: 5000,
    };
    const [normalized] = normalizeCartItemsForFullPayment([legacy]);
    expect(normalized.deposit_rate).toBe(100);
    expect(normalized.deposit_amount).toBe(10000);
    expect(normalized.remaining_amount).toBe(0);
    expect(normalized.quantity).toBe(2);
  });
});
