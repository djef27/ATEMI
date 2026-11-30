import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import ProductCard from '@/components/product-card';
import type { PublicProduct } from '@/types';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('@/hooks/use-cart', () => ({
  useCart: (selector: (state: { addItem: jest.Mock }) => unknown) => selector({ addItem: jest.fn() }),
}));

jest.mock('@/components/toast-provider', () => ({
  useToast: () => ({ showToast: jest.fn() }),
}));

const product = {
  id: 'p1',
  name: 'Sac test',
  slug: 'sac-test',
  selling_price: 12000,
  stock: 3,
  category: { id: 'c1', name: 'Sacs', slug: 'sacs' },
  vendor_name: 'Atelier Test',
} as unknown as PublicProduct;

describe('UX-12 — lien produit unique et action secondaire distincte', () => {
  it('n’expose qu’un seul lien vers la fiche et un bouton d’aperçu non superposé', () => {
    render(<ProductCard product={product} />);

    const productLinks = screen.getAllByRole('link');
    expect(productLinks).toHaveLength(1);
    expect(productLinks[0]).toHaveAttribute('href', '/products/sac-test');
    expect(productLinks[0]).toHaveTextContent('Sac test');

    const quickView = screen.getByRole('button', { name: /Aperçu rapide de Sac test/ });
    expect(quickView).not.toHaveAttribute('tabindex', '-1');
    expect(quickView.className).not.toMatch(/(?:^|\s)inset-0(?:\s|$)/);
    expect(productLinks[0].contains(quickView)).toBe(false);
  });

  it('ouvre l’aperçu depuis l’action secondaire sans dupliquer le lien', () => {
    render(<ProductCard product={product} />);
    fireEvent.click(screen.getByRole('button', { name: /Aperçu rapide de Sac test/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(2); // lien carte + lien fiche dans le dialogue
  });
});
