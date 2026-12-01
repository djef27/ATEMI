import fs from 'fs';
import path from 'path';

/**
 * UX-37 / UX-38 — cohérence documentation design ↔ code.
 *
 * UX-37 : les docs affirmaient que les polices Manrope/Inter étaient
 * chargées avec `next/font`, alors que `src/app/layout.tsx` charge une
 * feuille Google Fonts via `<link>` (choix « offline-safe » : `next/font`
 * télécharge les polices à la compilation et peut faire échouer le build).
 *
 * UX-38 : `atemi-forest` était documentée `#173F35` (vert) alors que le code
 * définit `--atemi-forest: #252a27` (alias historique identique au charbon,
 * « la palette ATEMI n'utilise plus de vert »). La source de vérité est le
 * bloc `:root` de `globals.css`, référencé par `tailwind.config.ts`.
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

describe('UX-37 — la doc décrit le vrai mécanisme de chargement des polices', () => {
  const credits = read('docs/design/CREDITS.md');
  const designSystem = read('docs/design/DESIGN-SYSTEM.md');
  const layout = read('src/app/layout.tsx');

  it('le code charge bien Inter et Manrope via une feuille Google Fonts', () => {
    expect(layout).toMatch(/<link[^>]*rel="stylesheet"[^>]*>/i);
    expect(layout).toMatch(
      /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Inter[^"]*family=Manrope/i
    );
  });

  it('CREDITS.md ne prétend plus que next/font récupère les polices', () => {
    expect(credits).not.toMatch(/next\/font[^.\n]*récupère/i);
    expect(credits).toMatch(/feuille Google Fonts|<link>/i);
  });

  it('DESIGN-SYSTEM.md ne prétend plus que les polices sont chargées avec next/font', () => {
    expect(designSystem).not.toMatch(/chargées avec\s+`?next\/font`?/i);
    expect(designSystem).toMatch(/feuille Google Fonts|<link>/i);
  });
});

describe('UX-38 — la palette documentée est la palette du code', () => {
  const css = read('src/app/globals.css');
  const designSystem = read('docs/design/DESIGN-SYSTEM.md');
  const tailwind = read('tailwind.config.ts');

  it('globals.css reste la source de vérité : un seul définition par jeton', () => {
    for (const token of ['atemi-forest', 'atemi-charcoal', 'atemi-ivory']) {
      const definitions = css.match(
        new RegExp(`--${token}:`, 'g')
      );
      expect(definitions).toHaveLength(1);
    }
  });

  it('tailwind.config.ts référence les variables CSS sans valeur littérale', () => {
    expect(tailwind).toMatch(
      /forest:\s*'rgb\(var\(--atemi-forest-rgb\) \/ <alpha-value>\)'/
    );
    expect(tailwind).not.toMatch(/forest:\s*'#/i);
  });

  it('DESIGN-SYSTEM.md a la même valeur pour atemi-forest que le code', () => {
    const codeValue = cssToken(css, 'atemi-forest');
    const docValue = docToken(designSystem, 'atemi-forest');
    expect(codeValue).not.toBeNull();
    expect(docValue).not.toBeNull();
    expect(docValue).toBe(codeValue);
  });

  it('DESIGN-SYSTEM.md a la même valeur pour atemi-charcoal que le code', () => {
    const codeValue = cssToken(css, 'atemi-charcoal');
    const docValue = docToken(designSystem, 'atemi-charcoal');
    expect(codeValue).not.toBeNull();
    expect(docValue).not.toBeNull();
    expect(docValue).toBe(codeValue);
  });
});
