export const GENERIC_CATEGORY_IMAGE = '/images/placeholders/category.svg';
export const GENERIC_PRODUCT_IMAGE = '/images/placeholders/product.svg';

/**
 * Slugs explicitly handled by the category imagery helper.
 *
 * The repository currently contains no validated per-category photograph
 * (`public/images/categories/` only holds a .gitkeep). Each known slug is
 * therefore mapped explicitly to the neutral local motif until a licensed
 * visual is supplied; unknown slugs deliberately fall back to the same motif
 * instead of pointing at a missing file.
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
] as const;

const AMBIANCE_IMAGE_BY_SLUG: Readonly<Partial<Record<string, string>>> = Object.freeze({
  // Licensed Pexels ambiance only (never a product photo) — see
  // docs/design/IMAGE_LICENSES.md. Real category photos replace these when shot.
  perruques: '/images/ambiance/cheveux.webp',
  beaute: '/images/ambiance/soins.webp',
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
