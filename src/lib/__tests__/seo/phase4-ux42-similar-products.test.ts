import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(
  join(process.cwd(), 'src/app/products/[slug]/page.tsx'),
  'utf8'
);
const similarProductsSection = source.slice(source.indexOf('async function SimilarProducts'));

describe('UX-42 — images des produits similaires responsives', () => {
  it('remplace les dimensions fixes par fill et un sizes de grille mobile 2 colonnes', () => {
    expect(similarProductsSection).not.toMatch(/\bwidth=\{/);
    expect(similarProductsSection).not.toMatch(/\bheight=\{/);
    expect(similarProductsSection).toMatch(/<Image[\s\S]*?\bfill\b/);
    expect(similarProductsSection).toContain(
      'sizes="(max-width: 639px) calc(50vw - 1rem), 25vw"'
    );
  });

  it('préserve le JSON-LD Product et le canonical SEO déjà en place', () => {
    expect(source).toContain('application/ld+json');
    expect(source).toContain('buildProductJsonLd({');
    expect(source).toContain(
      'alternates: { canonical: `${getAppUrl()}/products/${encodeURIComponent(slug)}` }'
    );
  });
});
