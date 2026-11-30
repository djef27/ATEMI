import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import FooterInner from '@/components/footer-inner';
import { DEFAULT_CONTACT_CONFIG } from '@/lib/site-config';

let authenticated = false;

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({ usePathname: () => '/' }));
jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: authenticated ? { id: 'u1' } : null, profile: null, loading: false }),
}));

function renderFooter() {
  return render(<FooterInner categories={[]} contact={DEFAULT_CONTACT_CONFIG} social={{}} />);
}

describe('UX-31 — liens de compte dans le pied de page', () => {
  beforeEach(() => { authenticated = false; });

  it('propose la connexion aux visiteurs non authentifiés sans liens protégés', () => {
    renderFooter();
    expect(screen.getByRole('link', { name: 'Connexion' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('link', { name: 'Mes commandes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mon compte' })).not.toBeInTheDocument();
  });

  it('affiche les liens de compte après authentification', () => {
    authenticated = true;
    renderFooter();
    expect(screen.getByRole('link', { name: 'Mes commandes' })).toHaveAttribute('href', '/mes-commandes');
    expect(screen.getByRole('link', { name: 'Mon compte' })).toHaveAttribute('href', '/mon-compte');
    expect(screen.queryByRole('link', { name: 'Connexion' })).not.toBeInTheDocument();
  });
});
