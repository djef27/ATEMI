import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import type { AnchorHTMLAttributes, ImgHTMLAttributes, ReactNode } from 'react';
import CartPage from '@/app/cart/page';
import ConfirmationPage from '@/app/confirmation/page';
import ResetPasswordPage from '@/app/(auth)/reset-password/page';

let mockHydrated = false;
const mockPending = new Promise<never>(() => undefined);
let mockUseSearchParams = () => {
  throw mockPending;
};
const mockCreateClient = jest.fn();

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

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
  useSearchParams: () => mockUseSearchParams(),
}));

jest.mock('@/hooks/use-cart', () => ({
  useCart: () => ({ getSubtotal: () => 0, clearCart: jest.fn() }),
}));

jest.mock('@/stores/cart', () => ({
  useHydratedCart: () => ({ items: [], itemCount: 0, hydrated: mockHydrated }),
}));

jest.mock('@/components/cart-item-row', () => ({
  __esModule: true,
  default: () => <div>article</div>,
}));

jest.mock('@/components/breadcrumbs', () => ({
  __esModule: true,
  default: () => <nav>fil d’Ariane</nav>,
}));

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => mockCreateClient(),
}));

describe('UX-17 — spinners annoncés aux lecteurs d’écran', () => {
  beforeEach(() => {
    mockHydrated = false;
    mockUseSearchParams = () => {
      throw mockPending;
    };
    mockCreateClient.mockReturnValue({
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: jest.fn() } } }),
        getSession: () => mockPending,
      },
    });
  });

  it('annonce le chargement du panier dans une région live', () => {
    render(<CartPage />);
    expect(screen.getByRole('status')).toHaveTextContent(/Chargement du panier/);
  });

  it('annonce le chargement de la confirmation dans une région live', () => {
    render(<ConfirmationPage />);
    expect(screen.getByRole('status')).toHaveTextContent(/Chargement de la confirmation/);
  });

  it('annonce le chargement de la réinitialisation dans une région live', () => {
    render(<ResetPasswordPage />);
    expect(screen.getByRole('status')).toHaveTextContent(/Chargement du mot de passe/);
  });
});
