import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import CategoryCard from '@/components/home/CategoryCard';
import HeroSection from '@/components/home/HeroSection';
import ProductGrid from '@/components/home/ProductGrid';
import CatalogHero from '@/components/catalog-hero';
import { CATEGORY_IMAGE_SLUGS, GENERIC_CATEGORY_IMAGE, getCategoryImage } from '@/lib/category-imagery';
import type { HomeProduct } from '@/lib/supabase/queries';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('@/components/home/ScrollReveal', () => ({
  ScrollReveal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const product = {
  id: 'p1',
  name: 'Sac en tissu',
  slug: 'sac-en-tissu',
  selling_price: 15000,
  deposit_rate: 30,
  deposit_amount: 4500,
  stock: 2,
  vendor_name: 'Atelier Test',
  vendor_city: 'Cotonou',
  image_url: '/images/product-a.png',
  category_slug: 'sacs',
  created_at: '2026-01-01',
} as HomeProduct;

describe('UX-27 — images de catégorie sensibles au slug', () => {
  it('reconnaît explicitement les slugs connus et normalise la casse', () => {
    expect(CATEGORY_IMAGE_SLUGS).toEqual(expect.arrayContaining(['mode', 'sacs', 'beaute']));
    expect(getCategoryImage(' Mode ')).toBe(getCategoryImage('mode'));
    expect(getCategoryImage('inconnu')).toBe(GENERIC_CATEGORY_IMAGE);
    expect(getCategoryImage(null)).toBe(GENERIC_CATEGORY_IMAGE);
  });
});

describe('UX-23 — alt porteurs de sens', () => {
  it('donne un alt au visuel de catégorie', () => {
    render(<CategoryCard name="Sacs" slug="sacs" imageUrl={null} />);
    expect(screen.getByRole('img', { name: 'Sacs' })).toHaveAttribute('src', getCategoryImage('sacs'));
  });

  it('donne un alt au visuel produit du hero et des grilles', () => {
    const { unmount } = render(<HeroSection featuredProduct={product} />);
    expect(screen.getByRole('img', { name: 'Sac en tissu' })).toBeInTheDocument();
    unmount();

    render(<ProductGrid tagline="Sélection" title="À découvrir" products={[product]} />);
    expect(screen.getByRole('img', { name: 'Sac en tissu' })).toBeInTheDocument();
  });

  it('décrit le visuel d’ambiance de repli du hero (licence Pexels)', () => {
    const { container } = render(<HeroSection />);
    const image = container.querySelector('img');
    // Phase 2: the fallback is now a real licensed ambiance portrait that
    // carries the hero visual — it gets a meaningful alt, not an empty one.
    expect(image).toHaveAttribute('alt', 'Portrait ambiance — rituel de beauté');
  });

  it('adapte le hero du catalogue avec une photo produit existante', () => {
    render(
      <CatalogHero
        featuredProduct={{
          name: 'Sac en tissu',
          slug: 'sac-en-tissu',
          selling_price: 15000,
          image_url: '/images/product-a.png',
        }}
      />
    );

    expect(screen.getByRole('img', { name: 'Sac en tissu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Découvrir Sac en tissu' })).toHaveAttribute(
      'href',
      '/products/sac-en-tissu'
    );
  });

  it('garde le hero d’accueil clair et éditorial', () => {
    const { container } = render(<HeroSection featuredProduct={product} />);
    expect(container.querySelector('section')).toHaveClass('bg-atemi-ivory');
    expect(container.querySelector('section')).not.toHaveClass('bg-atemi-forest');
  });
});

describe('UX-41 — sizes de la grille mobile', () => {
  it('utilise la largeur réelle de la carte sur petit écran', () => {
    render(<ProductGrid tagline="Sélection" title="À découvrir" products={[product]} />);
    const image = screen.getByRole('img', { name: 'Sac en tissu' });
    expect(image.getAttribute('sizes')).toContain('260px');
    expect(image.getAttribute('sizes')).not.toContain('(max-width: 640px) 50vw');
  });
});
