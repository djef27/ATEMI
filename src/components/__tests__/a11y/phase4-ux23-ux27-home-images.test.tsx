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
    // Les visuels non-SVG passent par l'optimiseur Next (/_next/image?url=…) :
    // on décode l'URL pour vérifier que la carte pointe bien vers le visuel
    // mappé pour ce slug, que l'image soit optimisée ou non.
    const src = screen.getByRole('img', { name: 'Sacs' }).getAttribute('src') ?? '';
    expect(decodeURIComponent(src)).toContain(getCategoryImage('sacs'));
  });

  it('donne un alt au visuel produit du hero et des grilles', () => {
    const { unmount } = render(<HeroSection featuredProduct={product} />);
    // Phase 6 §3.1: hero image is always the licensed ambiance visual;
// the (ineligible) mock product no longer drives it.
    expect(screen.getByRole('img', { name: 'Portrait ambiance — rituel de beauté' })).toBeInTheDocument();
    expect(screen.queryByText('Sélection Atémi')).toBeNull();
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

  it('affiche la carte vedette du catalogue uniquement pour un produit éligible (Phase 6 §3.1)', () => {
    const { unmount } = render(
      <CatalogHero
        featuredProduct={{
          name: 'Sac en tissu',
          slug: 'sac-en-tissu',
          selling_price: 15000,
          image_url: '/images/product-a.png',
          category_slug: 'sacs',
          stock: 2,
          featured: false,
        }}
      />
    );
    // Non-eligible (no admin marker, non-beauty category): card hidden.
    expect(screen.queryByRole('link', { name: 'Découvrir Sac en tissu' })).toBeNull();
    unmount();

    render(
      <CatalogHero
        featuredProduct={{
          name: 'Perruque lisse',
          slug: 'perruque-lisse',
          selling_price: 45000,
          image_url: '/images/product-a.png',
          category_slug: 'perruques',
          stock: 3,
          featured: true,
        }}
      />
    );

    expect(screen.getByRole('img', { name: 'Perruque lisse' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Découvrir Perruque lisse' })).toHaveAttribute(
      'href',
      '/products/perruque-lisse'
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
