import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import ScrollToTop from '@/components/scroll-to-top';

let currentPath = '/products';

jest.mock('next/navigation', () => ({ usePathname: () => currentPath }));

describe('UX-14 — bouton retour en haut et barres mobiles admin/vendeur', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'scrollY', { value: 800, writable: true });
  });

  it.each(['/admin', '/admin/commandes', '/vendor', '/vendor/produits'])(
    'est masqué sur %s',
    (path) => {
      currentPath = path;
      render(<ScrollToTop />);
      fireEvent.scroll(window);
      expect(screen.queryByRole('button', { name: 'Retour en haut' })).not.toBeInTheDocument();
    }
  );

  it('reste disponible sur une page publique', () => {
    currentPath = '/products';
    render(<ScrollToTop />);
    fireEvent.scroll(window);
    expect(screen.getByRole('button', { name: 'Retour en haut' })).toBeInTheDocument();
  });
});
