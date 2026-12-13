import { BEAUTY_CATEGORY_SLUGS, isDemoProduct, isEligibleFeaturedProduct } from '../../catalog/featured';

// Phase 6 §3.1: featured-slot eligibility matrix.
describe('featured eligibility (Phase 6 §3.1)', () => {
  const base = {
    slug: 'perruque-lisse-40cm',
    name: 'Perruque lisse 40 cm',
    category_slug: 'perruques',
    stock: 5,
    image_url: 'https://hmjvjepmnvtoabddsxeu.supabase.co/storage/v1/object/public/product-media/x/y.jpg',
    featured: true,
    status: 'active',
  };

  it('accepts a fully eligible beauty product', () => {
    expect(isEligibleFeaturedProduct(base)).toBe(true);
  });

  it('rejects the observed junk demo product (bijoux category, no flag, demo-style data)', () => {
    expect(
      isEligibleFeaturedProduct({
        slug: 'gghhdd',
        name: 'Gghhdd',
        category_slug: 'bijoux',
        stock: 16,
        image_url: 'https://hmjvjepmnvtoabddsxeu.supabase.co/storage/v1/object/public/product-media/f21/shot.png',
        featured: false,
        status: 'active',
      })
    ).toBe(false);
  });

  it('requires the explicit admin featured marker', () => {
    expect(isEligibleFeaturedProduct({ ...base, featured: false })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, featured: undefined })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, featured: null })).toBe(false);
  });

  it('requires a beauty-domain category', () => {
    for (const slug of ['bijoux', 'electronique', 'maison', 'mode', 'sacs', 'chaussures', null, '']) {
      expect(isEligibleFeaturedProduct({ ...base, category_slug: slug })).toBe(false);
    }
    for (const slug of BEAUTY_CATEGORY_SLUGS) {
      expect(isEligibleFeaturedProduct({ ...base, category_slug: slug })).toBe(true);
    }
  });

  it('requires stock and a present image', () => {
    expect(isEligibleFeaturedProduct({ ...base, stock: 0 })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, stock: null })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, image_url: '' })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, image_url: null })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, image_url: '   ' })).toBe(false);
  });

  it('rejects inactive products when status is known', () => {
    expect(isEligibleFeaturedProduct({ ...base, status: 'draft' })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, status: 'archived' })).toBe(false);
  });

  it('never features DEMO products (seed convention)', () => {
    expect(isDemoProduct({ slug: 'demo-perruque-lisse-40cm', name: 'DEMO — Perruque' })).toBe(true);
    expect(isDemoProduct({ slug: 'perruque', name: 'DEMO — Test' })).toBe(true);
    expect(isDemoProduct(base)).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, slug: 'demo-perruque-lisse-40cm' })).toBe(false);
    expect(isEligibleFeaturedProduct({ ...base, name: 'DEMO — Perruque lisse' })).toBe(false);
  });

  it('rejects null/undefined candidates', () => {
    expect(isEligibleFeaturedProduct(null)).toBe(false);
    expect(isEligibleFeaturedProduct(undefined)).toBe(false);
    expect(isEligibleFeaturedProduct({})).toBe(false);
  });
});
