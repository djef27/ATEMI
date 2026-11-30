import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const doc = readFileSync(
  join(process.cwd(), 'docs/PRODUCTION_READINESS.md'),
  'utf8'
);

describe('UX-40 — documentation du hero du catalogue', () => {
  it('ne cite plus hero-catalogue.webp comme image visible du catalogue', () => {
    expect(doc).not.toMatch(/\|\s*`\/images\/hero-catalogue\.webp`\s*\|\s*200\s*\|/);
    expect(doc).not.toMatch(/HTML de `\/products` contient bien `\/images\/hero-catalogue\.webp`/);
    expect(doc).toContain('Le catalogue Atémi');
    expect(doc).toContain('Des pièces à découvrir.');
  });

  it('conserve l’asset historique sur disque sans le déclarer comme utilisé', () => {
    expect(existsSync(join(process.cwd(), 'public/images/hero-catalogue.webp'))).toBe(true);
    expect(doc).toMatch(/asset historique/);
    expect(doc).toMatch(/n'est plus référencé/);
  });
});
