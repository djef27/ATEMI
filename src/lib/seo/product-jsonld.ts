import { getAppUrl } from '@/lib/app-url';

export interface ProductJsonLdInput {
  name: string;
  description: string;
  imageUrl: string;
  price: number;
  stock: number;
  slug: string;
}

/**
 * Builds the `Product` structured data for a product page.
 *
 * This lives outside `src/app/products/[slug]/page.tsx` because Next.js only
 * allows a fixed set of named exports in route modules. Keeping it as a pure
 * helper here makes it both build-safe and directly testable.
 */
export function buildProductJsonLd({
  name,
  description,
  imageUrl,
  price,
  stock,
  slug,
}: ProductJsonLdInput) {
  const baseUrl = getAppUrl();
  const absoluteImageUrl = /^https?:\/\//i.test(imageUrl)
    ? imageUrl
    : `${baseUrl}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description,
    image: [absoluteImageUrl],
    offers: {
      '@type': 'Offer',
      priceCurrency: 'XOF',
      price,
      availability: stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `${baseUrl}/products/${encodeURIComponent(slug)}`,
    },
  };
}
