import { readFileSync } from 'fs';
import { join } from 'path';

// jsdom has no TextEncoder, which next/cache pulls in. Only the pure JSON-LD
// builder is under test here, so an identity wrapper is sufficient.
jest.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));

type ProductJsonLd = {
  '@context': string;
  '@type': string;
  name: string;
  description: string;
  image: string[];
  offers: { priceCurrency: string; price: string | number; availability: string; url: string };
};

type BuildProductJsonLd = (input: {
  name: string;
  description: string;
  imageUrl: string;
  price: number;
  stock: number;
  slug: string;
}) => ProductJsonLd;

describe('SEO UX-06 — JSON-LD Product', () => {
  const originalEnvironment = {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_URL: process.env.VERCEL_URL,
    CONTEXT: process.env.CONTEXT,
    URL: process.env.URL,
    DEPLOY_PRIME_URL: process.env.DEPLOY_PRIME_URL,
  };

  let buildProductJsonLd: BuildProductJsonLd;

  beforeEach(async () => {
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_URL;
    delete process.env.CONTEXT;
    delete process.env.URL;
    delete process.env.DEPLOY_PRIME_URL;
    process.env.NEXT_PUBLIC_APP_URL = 'https://atemi.bj';
    const seoModule = await import('@/lib/seo/product-jsonld');
    buildProductJsonLd = seoModule.buildProductJsonLd as BuildProductJsonLd;
  });

  afterAll(() => {
    for (const [name, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  const baseInput = {
    name: 'Robe bleue',
    description: 'Une robe bleue faite main à Cotonou.',
    imageUrl: '/images/robe.jpg',
    price: 12500,
    stock: 3,
    slug: 'robe-bleue',
  };

  it('construit un JSON-LD Product complet avec une image absolue via getAppUrl()', () => {
    expect(typeof buildProductJsonLd).toBe('function');

    const jsonLd = buildProductJsonLd(baseInput);

    expect(jsonLd).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Robe bleue',
      description: 'Une robe bleue faite main à Cotonou.',
      image: ['https://atemi.bj/images/robe.jpg'],
      offers: {
        priceCurrency: 'XOF',
        availability: 'https://schema.org/InStock',
        url: 'https://atemi.bj/products/robe-bleue',
      },
    });
    expect(String(jsonLd.offers.price)).toBe('12500');
  });

  it('gère rupture de stock et image déjà absolue', () => {
    const jsonLd = buildProductJsonLd({
      ...baseInput,
      imageUrl: 'https://cdn.atemi.bj/robe.jpg',
      stock: 0,
    });

    expect(jsonLd.image).toContain('https://cdn.atemi.bj/robe.jpg');
    expect(jsonLd.offers.availability).toBe('https://schema.org/OutOfStock');
  });

  it('n’injecte qu’un seul bloc Product, en plus du BreadcrumbList existant', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/app/products/[slug]/page.tsx'),
      'utf8'
    );
    const jsonLdSource = readFileSync(
      join(process.cwd(), 'src/lib/seo/product-jsonld.ts'),
      'utf8'
    );
    expect(source.match(/application\/ld\+json/g)).toHaveLength(1);
    expect(jsonLdSource.match(/'@type': 'Product'/g)).toHaveLength(1);
    expect(source.match(/buildProductJsonLd\(\{/g)).toHaveLength(1);
    expect(source).not.toMatch(/^export function buildProductJsonLd/m);
    expect(source).toContain('<Breadcrumbs');
    expect(source).toContain('getAppUrl()');
  });
});
