import { readFileSync } from 'fs';
import { join } from 'path';

function normalizedSource(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), 'utf8').replace(/\s+/g, ' ');
}

describe('SEO UX-03 — canonical', () => {
  it('la page d’accueil expose un canonical absolu basé sur getAppUrl()', () => {
    const source = normalizedSource('src/app/page.tsx');
    expect(source).toContain("from '@/lib/app-url'");
    expect(source).toContain('getAppUrl');
    expect(source).toContain('alternates: { canonical: `${getAppUrl()}/` }');
  });

  it('le catalogue expose un canonical stable, sans query de filtre ou de pagination', () => {
    const source = normalizedSource('src/app/products/page.tsx');
    expect(source).toContain("from '@/lib/app-url'");
    expect(source).toContain('getAppUrl');
    expect(source).toContain('alternates: { canonical: `${getAppUrl()}/products` }');
    expect(source).not.toMatch(/canonical:[^}]*searchParams/);
  });

  it('la fiche produit expose un canonical absolu basé sur le slug', () => {
    const source = normalizedSource('src/app/products/[slug]/page.tsx');
    expect(source).toContain("from '@/lib/app-url'");
    expect(source).toContain('getAppUrl');
    expect(source).toContain('alternates: { canonical: `${getAppUrl()}/products/${encodeURIComponent(slug)}` }');
  });

  it(
    'documente la limite : cgv/ et politique-de-confidentialite/ ne figurent pas dans la liste ' +
      'des fichiers autorisés ; aucun canonical global ne doit être posé dans le layout racine'
  , () => {
    const layout = normalizedSource('src/app/layout.tsx');
    // Un canonical dans le layout racine serait hérité par TOUTES les routes et
    // écraserait les canonicals spécifiques. Les pages légales doivent donc être
    // traitées par leurs propriétaires, pas ici.
    expect(layout).not.toContain('canonical:');
    expect(layout).toContain('metadataBase: new URL(getAppUrl())');
  });
});
