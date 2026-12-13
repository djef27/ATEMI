import fs from 'fs';
import path from 'path';

/**
 * Fusion Velvety × ATEMI (2026-12-02) — jetons, typographie éditoriale et
 * pages clés.
 *
 * Source : capture Figma « Velvety — Beauty and Wellness Website UI Kit ».
 * Seule la couleur de fond relevée `#D2DDBF` est reprise comme inspiration ;
 * aucune image, police ni composant du kit n’est copié (sa licence et ses
 * conditions de publication restent `NON VÉRIFIÉES`). La police IvyMode Light
 * de la maquette n’est pas utilisée : licence commerciale non vérifiée, donc
 * remplacée par une serif ouverte (Fraunces, SIL OFL).
 *
 * Le test vérifie : présence et valeurs des jetons, mappage Tailwind sans
 * littéral, chargement de la police, contrastes WCAG calculés, application
 * aux pages clés et cohérence de la documentation.
 */
const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

const cssToken = (css: string, name: string): string | null => {
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  return match ? match[1].replace('#', '').toLowerCase() : null;
};

const docToken = (md: string, name: string): string | null => {
  const match = md.match(
    new RegExp(`\\|\\s*\`${name}\`\\s*\\|\\s*\`(#?[0-9a-fA-F]{6})\``, 'i')
  );
  return match ? match[1].replace('#', '').toLowerCase() : null;
};

/** Luminance relative WCAG en sRGB. */
const luminance = (hex: string): number => {
  const channels = [0, 2, 4].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};

const contrast = (a: string, b: string): number => {
  const la = luminance(a);
  const lb = luminance(b);
  const [light, dark] = la > lb ? [la, lb] : [lb, la];
  return (light + 0.05) / (dark + 0.05);
};

describe('Fusion — jetons sage issus de la référence Velvety', () => {
  const css = read('src/app/globals.css');

  it('définit exactement une fois les jetons sage et leur variable RGB', () => {
    for (const token of ['atemi-sage', 'atemi-sage-surface', 'atemi-sage-text']) {
      const definitions = css.match(new RegExp(`--${token}:`, 'g'));
      expect(definitions).toHaveLength(1);
      expect(cssToken(css, token)).not.toBeNull();
    }
    expect(css).toMatch(/--atemi-sage-rgb:\s*210 221 191/);
    expect(css).toMatch(/--atemi-sage-text-rgb:\s*63 79 60/);
  });

  it('garde la couleur relevée sur la capture de référence', () => {
    expect(cssToken(css, 'atemi-sage')).toBe('d2ddbf');
  });

  it('tailwind.config.ts mappe les jetons sage sur des variables CSS', () => {
    const tailwind = read('tailwind.config.ts');
    expect(tailwind).toMatch(
      /sage:\s*'rgb\(var\(--atemi-sage-rgb\) \/ <alpha-value>\)'/
    );
    expect(tailwind).toMatch(
      /'sage-surface':\s*'rgb\(var\(--atemi-sage-surface-rgb\) \/ <alpha-value>\)'/
    );
    expect(tailwind).toMatch(
      /'sage-text':\s*'rgb\(var\(--atemi-sage-text-rgb\) \/ <alpha-value>\)'/
    );
    expect(tailwind).not.toMatch(/sage:\s*'#/i);
  });

  it('les contrastes WCAG des combinaisons prévues sont conformes', () => {
    const sage = cssToken(css, 'atemi-sage')!;
    const surface = cssToken(css, 'atemi-sage-surface')!;
    const sageText = cssToken(css, 'atemi-sage-text')!;
    const ivory = cssToken(css, 'atemi-ivory')!;
    const charcoal = cssToken(css, 'atemi-charcoal')!;

    // Texte sage sur fond ivoire (textes secondaires).
    expect(contrast(sageText, ivory)).toBeGreaterThanOrEqual(4.5);
    // Texte sage sur la surface sage (badges, encarts).
    expect(contrast(sageText, surface)).toBeGreaterThanOrEqual(4.5);
    // Texte charbon sur le sage (boutons, pastilles).
    expect(contrast(charcoal, sage)).toBeGreaterThanOrEqual(4.5);
    // Le sage clair n’est jamais utilisé comme texte sur ivoire.
    expect(contrast(sage, ivory)).toBeLessThan(4.5);
  });
});

describe('Fusion — typographie éditoriale ouverte', () => {
  it('globals.css déclare la variable de serif éditoriale Fraunces', () => {
    const css = read('src/app/globals.css');
    expect(css).toMatch(/--font-atemi-serif:\s*'Fraunces',\s*'Fraunces Fallback'/);
  });

  it('tailwind.config.ts expose la pile atemiSerif sans police littérale', () => {
    const tailwind = read('tailwind.config.ts');
    expect(tailwind).toMatch(
      /atemiSerif:\s*\[\s*'var\(--font-atemi-serif,\s*Fraunces\)'\s*,\s*'Georgia'\s*,\s*'serif'\s*\]/
    );
  });

  it('la mise en page charge Fraunces via @font-face auto-hébergée', () => {
    const layout = read('src/app/layout.tsx');
    const css = read('src/app/globals.css');
    // Phase 4 §4.1 fix: next/font/google crashes the Vercel build; fonts are
    // self-hosted WOFF2 with manual metric-adjusted fallbacks instead.
    expect(layout).not.toMatch(/from\s+['"]next\/font/);
    expect(layout).toMatch(/\/fonts\/fraunces-var\.woff2/);
    expect(layout).toMatch(/\/fonts\/inter-var\.woff2/);
    expect(layout).not.toMatch(/fonts\.googleapis\.com/);
    expect(css).toMatch(/@font-face\s*{\s*font-family:\s*'Fraunces'/);
    expect(css).toMatch(/@font-face\s*{\s*font-family:\s*'Fraunces Fallback'/);
  });
});

describe('Référence éditoriale — application aux pages clés', () => {
  it('l’accueil utilise une base claire, une serif et des accents limités', () => {
    const hero = read('src/components/home/HeroSection.tsx');
    expect(hero).toMatch(/font-atemiSerif/);
    expect(hero).toMatch(/bg-atemi-ivory/);
    expect(hero).toMatch(/text-atemi-terracotta-text/);
    expect(hero).not.toMatch(/bg-atemi-forest text-atemi-ivory/);

    const sectionHeader = read('src/components/home/SectionHeader.tsx');
    expect(sectionHeader).toMatch(/font-atemiSerif/);
  });

  it('le catalogue reprend une surface neutre et montre un vrai produit si disponible', () => {
    const catalogHero = read('src/components/catalog-hero.tsx');
    expect(catalogHero).toMatch(/bg-atemi-sand\/30/);
    expect(catalogHero).toMatch(/featuredProduct\?\.image_url/);
    expect(catalogHero).toMatch(/font-atemiSerif/);
  });

  it('la fiche produit utilise la serif éditoriale pour son titre', () => {
    const productPage = read('src/app/products/[slug]/page.tsx');
    expect(productPage).toMatch(
      /<h1[^>]*className="[^"]*font-atemiSerif[^"]*"/
    );
  });
});

describe('Fusion — documentation alignée', () => {
  const designSystem = read('docs/design/DESIGN-SYSTEM.md');
  const credits = read('docs/design/CREDITS.md');
  const css = read('src/app/globals.css');

  it('DESIGN-SYSTEM.md documente les jetons sage avec les valeurs du code', () => {
    for (const token of ['atemi-sage', 'atemi-sage-surface', 'atemi-sage-text']) {
      expect(docToken(designSystem, token)).toBe(cssToken(css, token));
    }
  });

  it('DESIGN-SYSTEM.md décrit Fraunces comme alternative ouverte à IvyMode', () => {
    expect(designSystem).toMatch(/Fraunces/);
    expect(designSystem).toMatch(/SIL Open Font License|OFL/i);
    expect(designSystem).toMatch(/IvyMode/);
    expect(designSystem).toMatch(/licence commerciale non vérifiée|non vérifiée/i);
  });

  it('CREDITS.md crédite Fraunces et déclare l’origine de la référence', () => {
    expect(credits).toMatch(/Fraunces/);
    expect(credits).toMatch(/SIL Open Font License/i);
    expect(credits).toMatch(/Velvety/);
    expect(credits).toMatch(/aucun asset|aucune image|aucun élément/i);
  });
});
