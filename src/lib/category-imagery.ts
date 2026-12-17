export const GENERIC_CATEGORY_IMAGE = '/images/placeholders/category.svg';
export const GENERIC_PRODUCT_IMAGE = '/images/placeholders/product.svg';

/**
 * Slugs explicitly handled by the category imagery helper.
 *
 * Known slugs map to a dedicated local photograph when one is supplied in
 * `public/images/categories/` (see docs/design/IMAGE_LICENSES.md for
 * provenance); slugs without a photograph deliberately fall back to the
 * neutral local motif instead of pointing at a missing file.
 */
export const CATEGORY_IMAGE_SLUGS = [
  'mode',
  'perruques',
  'accessoires',
  'chaussures',
  'beaute',
  'sacs',
  'bijoux',
  'maison',
  'electronique',
  'autres',
  'soins-du-corps',
  'maquillage',
  'parfums',
] as const;

const AMBIANCE_IMAGE_BY_SLUG: Readonly<Partial<Record<string, string>>> = Object.freeze({
  // Dedicated local visuals (public/images/categories/) supplied for the
  // redesign — provenance recorded in docs/design/IMAGE_LICENSES.md.
  mode: '/images/categories/mode.webp',
  sacs: '/images/categories/sacs.webp',
  chaussures: '/images/categories/chaussures.webp',
  accessoires: '/images/categories/accessoires.webp',
  beaute: '/images/categories/beaute.webp',
  'soins-du-corps': '/images/categories/soins-du-corps.webp',
  maquillage: '/images/categories/maquillage.webp',
  parfums: '/images/categories/parfums.webp',
  // Licensed Pexels ambiance only (never a product photo) — see
  // docs/design/IMAGE_LICENSES.md. Real category photos replace these when shot.
  perruques: '/images/ambiance/cheveux.webp',
});

const CATEGORY_IMAGE_BY_SLUG: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(CATEGORY_IMAGE_SLUGS.map((slug) => [slug, AMBIANCE_IMAGE_BY_SLUG[slug] || GENERIC_CATEGORY_IMAGE]))
);

function normalizeSlug(slug: string): string {
  return slug
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getCategoryImage(slug?: string | null): string {
  if (!slug) return GENERIC_CATEGORY_IMAGE;
  return CATEGORY_IMAGE_BY_SLUG[normalizeSlug(slug)] ?? GENERIC_CATEGORY_IMAGE;
}
