import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import type { AnchorHTMLAttributes, ImgHTMLAttributes, ReactNode } from 'react';
import CartPage from '@/app/cart/page';

let mockHydrated = true;
let mockItems: Array<{ product_id: string; name: string; quantity: number }> = [];
const mockGetSubtotal = jest.fn(() => 0);

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ src, alt, ...props }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) =>
    createElement('img', { src, alt, ...props }),
}));

jest.mock('@/hooks/use-cart', () => ({
  useCart: () => ({ getSubtotal: () => mockGetSubtotal(), clearCart: jest.fn() }),
}));

jest.mock('@/stores/cart', () => ({
  useHydratedCart: () => ({
    items: mockItems,
    itemCount: mockItems.reduce((total, item) => total + item.quantity, 0),
    hydrated: mockHydrated,
  }),
}));

jest.mock('@/components/cart-item-row', () => ({
  __esModule: true,
  default: () => <div>article</div>,
}));

jest.mock('@/components/breadcrumbs', () => ({
  __esModule: true,
  default: () => <nav>fil d’Ariane</nav>,
}));

describe('UX-18 — états du panier annoncés', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHydrated = true;
    mockItems = [];
    mockGetSubtotal.mockImplementation(() => 0);
  });

  it('annonce le panier vide dans une région live', () => {
    render(<CartPage />);
    expect(screen.getByRole('status')).toHaveTextContent(/Votre panier est vide/);
  });

  it('affiche une alerte et un bouton Réessayer quand le total ne peut pas être calculé', () => {
    mockItems = [{ product_id: 'p1', name: 'Produit', quantity: 1 }];
    mockGetSubtotal.mockImplementation(() => {
      throw new Error('données du panier invalides');
    });

    render(<CartPage />);

    expect(screen.getByRole('alert')).toHaveTextContent(/Impossible d’afficher le panier/);
    const retry = screen.getByRole('button', { name: 'Réessayer' });
    mockGetSubtotal.mockImplementation(() => 4200);
    fireEvent.click(retry);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Panier/);
  });
});
