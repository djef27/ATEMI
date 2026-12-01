import fs from 'fs';
import path from 'path';

/**
 * UX-10 — carrousel horizontal de la page d’accueil à 320 px.
 *
 * Le constat : conteneur à barre de défilement masquée (`scrollbar-hide`) et
 * `snap-mandatory`, sans indication ni contrôle clavier — impossible de
 * savoir qu’il y a plus de produits, et impossible de le faire défiler au
 * clavier.
 *
 * Correction : barre visible, zone défilante nommée et focalisable
 * (`role="region"`, `aria-label`, `tabIndex={0}`) avec anneau de focus, plus
 * une indication visuelle sur petit écran.
 */
const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

const SOURCE_PATH = 'src/components/home/ProductGrid.tsx';

describe('UX-10 — carrousel produit percevable et utilisable au clavier', () => {
  const source = read(SOURCE_PATH);

  it('la zone défilante est une région nommée et focalisable', () => {
    expect(source).toMatch(/role="region"/);
    expect(source).toMatch(/aria-label="[^"]*d[ée]filement[^"]*"/i);
    expect(source).toMatch(/tabIndex=\{0\}/);
  });

  it('la zone défilante a un indicateur de focus visible', () => {
    const scroller = source.match(
      /<div[^>]*role="region"[\s\S]*?className="([^"]*)"/
    );
    expect(scroller).not.toBeNull();
    expect(scroller![1]).toMatch(/focus-visible:/);
  });

  it('la barre de défilement n’est plus masquée', () => {
    expect(source).not.toMatch(/scrollbar-hide/);
  });

  it('une indication de défilement est visible sur petit écran', () => {
    expect(source).toMatch(/sm:hidden/);
    expect(source).toMatch(/Faites glisser|Glissez|Faire glisser/i);
  });

  it('le défilement horizontal avec accroche est conservé', () => {
    expect(source).toMatch(/overflow-x-auto/);
    expect(source).toMatch(/snap-x/);
  });
});
