import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import HeroSection from '@/components/home/HeroSection';
import type { HomeProduct } from '@/lib/supabase/queries';

// Phase 6 §3.1: the hero image is always the licensed static ambiance
// visual; the featured card only appears for a fully eligible product
// (admin marker + beauty category + stock + image, never DEMO).
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

const junkProduct: HomeProduct = {
  id: 'f21fd4fe-36d1-4911-a0e7-c9117dab9b90',
  name: 'Gghhdd',
  slug: 'gghhdd',
  selling_price: 30000,
  deposit_rate: 100,
  deposit_amount: 30000,
  stock: 16,
  vendor_name: 'Vendeur test',
  vendor_city: null,
  image_url:
    'https://hmjvjepmnvtoabddsxeu.supabase.co/storage/v1/object/public/product-media/f21/shot.png',
  category_slug: 'bijoux',
  created_at: '2026-10-19T09:13:29.418808+00:00',
  featured: false,
};

const eligibleProduct: HomeProduct = {
  ...junkProduct,
  name: 'Perruque lisse 40 cm',
  slug: 'perruque-lisse-40cm',
  category_slug: 'perruques',
  featured: true,
};

describe('Phase 6 §3.1 — hero éditorial et carte vedette conditionnelle', () => {
  it('avec un produit hors-sujet : image d’ambiance statique, aucune carte Sélection', () => {
    render(<HeroSection featuredProduct={junkProduct} />);
    const img = screen.getByAltText('Portrait ambiance — rituel de beauté');
    expect(img.getAttribute('src')).toContain('hero-ritual');
    expect(screen.queryByText('Sélection Atémi')).toBeNull();
    expect(screen.getByText('Consulter le catalogue complet')).toBeTruthy();
  });

  it('sans produit : image d’ambiance et carte catalogue, aucun trou', () => {
    const { container } = render(<HeroSection />);
    expect(screen.getByAltText('Portrait ambiance — rituel de beauté')).toBeTruthy();
    expect(screen.queryByText('Sélection Atémi')).toBeNull();
    expect(container.querySelector('figcaption')).not.toBeNull();
  });

  it('avec un produit éligible : carte Sélection affichée, image toujours d’ambiance', () => {
    render(<HeroSection featuredProduct={eligibleProduct} />);
    expect(screen.getByText('Sélection Atémi')).toBeTruthy();
    expect(screen.getByText('Perruque lisse 40 cm')).toBeTruthy();
    const img = screen.getByAltText('Portrait ambiance — rituel de beauté');
    expect(img.getAttribute('src')).toContain('hero-ritual');
  });

  it('un produit DEMO même marqué vedette reste masqué', () => {
    render(
      <HeroSection
        featuredProduct={{ ...eligibleProduct, slug: 'demo-perruque-lisse-40cm', name: 'DEMO — Perruque' }}
      />
    );
    expect(screen.queryByText('Sélection Atémi')).toBeNull();
  });
});
