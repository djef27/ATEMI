import robots from '@/app/robots';

function getDisallowPatterns(): string[] {
  const { rules } = robots();
  const list = Array.isArray(rules) ? rules : [rules];
  const patterns: string[] = [];
  for (const rule of list) {
    if (Array.isArray(rule.disallow)) patterns.push(...rule.disallow);
    else if (typeof rule.disallow === 'string') patterns.push(rule.disallow);
  }
  return patterns;
}

describe('SEO UX-02 / UX-07 — robots.txt', () => {
  it('interdit les deux formes (avec et sans slash final) de chaque chemin sensible', () => {
    const disallow = getDisallowPatterns();
    const sensitivePaths = [
      '/admin',
      '/vendor',
      '/api',
      '/mobile-preview',
      '/checkout',
      '/cart',
      '/paiement',
      '/recu',
      '/confirmation',
      '/mon-compte',
      '/mes-commandes',
      '/suivi',
    ];

    for (const path of sensitivePaths) {
      expect(disallow).toContain(path);
      expect(disallow).toContain(`${path}/`);
    }
  });

  it(
    'documente la limite : les pages sensibles appartiennent à d’autres agents (composants client, ' +
      'donc pas d’export metadata autorisé ici) ; robots.txt reste le seul contrôle modifiable dans cette phase'
  , () => {
    const disallow = getDisallowPatterns();
    const pageOwnedPaths = [
      '/cart',
      '/checkout',
      '/paiement',
      '/confirmation',
      '/mon-compte',
      '/suivi',
      '/recu',
    ];

    // Le test vérifie que la couverture robots.txt compense l'absence de
    // `robots: { index: false, follow: false }` dans ces fichiers non autorisés.
    for (const path of pageOwnedPaths) {
      expect(disallow).toContain(path);
      expect(disallow).toContain(`${path}/`);
    }
  });

  it('conserve la règle d’autorisation globale et le sitemap', () => {
    const config = robots();
    expect(config.rules).toEqual(
      expect.arrayContaining([expect.objectContaining({ userAgent: '*', allow: '/' })])
    );
    expect(config.sitemap).toMatch(/\/sitemap\.xml$/);
  });
});
