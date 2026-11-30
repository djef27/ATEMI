import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import VendorLayout from '@/app/vendor/layout';

let currentPath = '/vendor';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({ usePathname: () => currentPath }));
jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { id: 'v1' }, profile: { full_name: 'Vendeur Test', role: 'vendor' } }),
}));

describe('UX-13 — navigation mobile vendeur', () => {
  it('ajoute une barre mobile distincte de la sidebar desktop', () => {
    currentPath = '/vendor/produits';
    render(<VendorLayout><div>Contenu vendeur</div></VendorLayout>);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation vendeur mobile' });
    expect(mobileNav.className).toMatch(/(?:^|\s)lg:hidden(?:\s|$)/);

    expect(within(mobileNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/vendor');
    expect(within(mobileNav).getByRole('link', { name: 'Mes produits' })).toHaveAttribute('href', '/vendor/produits');
    expect(within(mobileNav).getByRole('link', { name: 'Mes commandes' })).toHaveAttribute('href', '/vendor/commandes');
    expect(within(mobileNav).getByRole('link', { name: 'Mes produits' })).toHaveAttribute('aria-current', 'page');

    const main = document.querySelector('main');
    expect(main?.className).toMatch(/pb-20/);
    expect(main?.className).toMatch(/lg:pb-0/);
  });
});
