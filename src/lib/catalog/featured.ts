/**
 * Phase 6 §3.1 — eligibility for the homepage/catalogue "featured" slots.
 *
 * A product may only be featured when ALL conditions hold:
 *  - explicit admin marker `featured = true` (additive column, migration
 *    `20261213120000_product_featured_flag.sql` — until it is applied, no
 *    product is eligible and the blocks stay hidden, which is the safe side);
 *  - category in the beauty domain (by slug);
 *  - active status (when known) and stock > 0;
 *  - a present image_url;
 *  - not a DEMO product (seed convention: slug `demo-*` or name `DEMO …`),
 *    which must never be featured nor surfaced as real content.
 *
 * The hero image itself is always the licensed static ambiance visual;
 * an eligible featured product only fills the text card next to it.
 */
export const BEAUTY_CATEGORY_SLUGS = new Set([
  'beaute',
  'perruques',
  'cheveux',
  'soins',
  'parfums',
  'maquillage',
  'cosmetiques',
  'cosmetic',
  'cosmetics',
  'beauty',
  'hair',
  'skincare',
  'makeup',
]);

export interface FeaturedCandidate {
  slug?: string | null;
  name?: string | null;
  category_slug?: string | null;
  stock?: number | null;
  image_url?: string | null;
  featured?: boolean | null;
  status?: string | null;
}

export function isDemoProduct(product: Pick<FeaturedCandidate, 'slug' | 'name'>): boolean {
  const slug = (product.slug || '').toLowerCase();
  const name = (product.name || '').trim().toLowerCase();
  return slug.startsWith('demo-') || slug === 'demo' || name.startsWith('demo');
}

export function isEligibleFeaturedProduct(product: FeaturedCandidate | null | undefined): boolean {
  if (!product) return false;
  if (isDemoProduct(product)) return false;
  if (!product.featured) return false;
  if (!product.category_slug || !BEAUTY_CATEGORY_SLUGS.has(product.category_slug.toLowerCase())) return false;
  if (!product.image_url || !product.image_url.trim()) return false;
  if (typeof product.stock !== 'number' || product.stock <= 0) return false;
  if (product.status && product.status !== 'active') return false;
  return true;
}
