import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import type { AnchorHTMLAttributes, ImgHTMLAttributes, ReactNode } from 'react';
import CartPage from '@/app/cart/page';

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
  useCart: () => ({ getSubtotal: () => 0, clearCart: jest.fn() }),
}));

jest.mock('@/stores/cart', () => ({
  useHydratedCart: () => ({ items: [], itemCount: 0, hydrated: true }),
}));

jest.mock('@/components/cart-item-row', () => ({
  __esModule: true,
  default: () => <div>article</div>,
}));

jest.mock('@/components/breadcrumbs', () => ({
  __esModule: true,
  default: () => <nav>fil d’Ariane</nav>,
}));

describe('UX-23 — alt des images porteuses de sens', () => {
  it('donne un alt explicite à l’illustration du panier vide', () => {
    const { container } = render(<CartPage />);
    const image = container.querySelector('img[src="/images/editorial/empty-cart.svg"]');
    expect(image).not.toBeNull();
    expect(image?.getAttribute('alt')).toMatch(/panier vide/i);
  });
});
