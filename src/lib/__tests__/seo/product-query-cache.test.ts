import { readFileSync } from 'fs';
import { join } from 'path';

function rawProductPageSource(): string {
  return readFileSync(join(process.cwd(), 'src/app/products/[slug]/page.tsx'), 'utf8');
}

function productPageSource(): string {
  return rawProductPageSource().replace(/\s+/g, ' ');
}

function functionBody(source: string, signature: string): string {
  const start = source.indexOf(signature);
  expect(start).toBeGreaterThanOrEqual(0);
  const remainder = source.slice(start);
  const end = remainder.indexOf('\n}');
  return end === -1 ? remainder : remainder.slice(0, end);
}

describe('SEO UX-34 — requête produit partagée et mise en cache', () => {
  it('définit un loader unique mis en cache avec next/cache', () => {
    const source = productPageSource();
    expect(source).toContain("from 'next/cache'");
    expect(source).toContain('unstable_cache(');
    expect(source).toMatch(/async function loadProductBySlug\(slug: string\)/);
    expect(source).toContain(
      'const getCachedProductBySlug = unstable_cache(loadProductBySlug, [\'product-by-slug\']'
    );
  });

  it('generateMetadata et la page utilisent tous deux le loader mis en cache', () => {
    const source = rawProductPageSource();
    const metadataBody = functionBody(source, 'export async function generateMetadata');
    const pageBody = functionBody(source, 'export default async function ProductPage');

    expect(metadataBody).toContain('getCachedProductBySlug(slug)');
    expect(metadataBody).not.toContain('createPublicServerSupabaseClient');
    expect(pageBody).toContain('getCachedProductBySlug(slug)');
    expect(pageBody).not.toContain(".from('products')");
  });

  it('ne duplique pas la sélection complète des colonnes produit', () => {
    const source = productPageSource();
    const occurrences = source.match(/PRODUCT_COLUMNS/g) || [];
    expect(occurrences.length).toBeGreaterThanOrEqual(2);
    expect(source.match(/id, name, slug, description, selling_price/g)).toBeNull();
  });
});
