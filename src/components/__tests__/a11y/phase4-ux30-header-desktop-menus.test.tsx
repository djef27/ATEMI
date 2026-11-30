import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import HeaderInner from '@/components/header-inner';

const authState = { user: null as null | { id: string; email: string }, profile: null as null | { full_name: string; role: string } };

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({
    user: authState.user,
    profile: authState.profile,
    loading: false,
    signOut: jest.fn(),
    refreshProfile: jest.fn(),
  }),
}));

jest.mock('@/hooks/use-cart', () => ({
  useCart: (selector: (state: { items: unknown[] }) => unknown) => selector({ items: [] }),
}));

describe('UX-30 — menus desktop du header', () => {
  beforeEach(() => {
    authState.user = null;
    authState.profile = null;
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
  });

  it('ferme le menu Boutique avec Échap et au clic extérieur, et place le focus dans le menu', () => {
    render(<HeaderInner categories={[]} />);
    const trigger = screen.getByRole('button', { name: 'Boutique' });
    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('link', { name: 'Tous les produits' }).parentElement as HTMLElement;
    expect(menu.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.mouseDown(document.body);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Tous les produits' })).not.toBeInTheDocument();
  });

  it('applique la même fermeture et le même focus au menu utilisateur', () => {
    authState.user = { id: 'u1', email: 'client@example.com' };
    authState.profile = { full_name: 'Client Test', role: 'customer' };
    render(<HeaderInner categories={[]} />);

    const trigger = screen.getByRole('button', { name: /Client Test/ });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('link', { name: 'Mon compte' }).parentElement as HTMLElement;
    expect(menu.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.mouseDown(document.body);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});
