import fs from 'fs';
import path from 'path';

/**
 * ARCH-003 — le choix d'architecture (mutations via Route Handlers) doit être
 * documenté, avec les preuves reproductibles et la trajectoire de migration
 * vers des Server Actions.
 *
 * Le constat d'origine : aucune directive `use server` dans `src/`, toutes les
 * mutations passent par `fetch` navigateur vers les Route Handlers du dossier
 * `src/app/api` (fichiers `route.ts`).
 * L'audit ne réécrit pas en Server Actions (migration progressive, hors de ce
 * lot) : il documente le choix et les règles de migration.
 */
const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

const DOC_PATH = 'docs/audit/ARCHITECTURE.md';

describe('ARCH-003 — choix d’architecture documenté', () => {
  const doc = read(DOC_PATH);

  it('le document d’architecture existe', () => {
    expect(fs.existsSync(path.join(process.cwd(), DOC_PATH))).toBe(true);
    expect(doc.length).toBeGreaterThan(500);
  });

  it('décrit le choix actuel : mutations via Route Handlers et fetch navigateur', () => {
    expect(doc).toMatch(/Route Handlers|src\/app\/api\/\*\*\/route\.ts/);
    expect(doc).toMatch(/\bfetch\b/);
    // Le constat d'origine : aucune Server Action écrite à ce jour.
    expect(doc).toMatch(/'use server'/);
  });

  it('explique les raisons du choix (validation, contrôle d’origine, tests)', () => {
    expect(doc).toMatch(/valid/i);
    expect(doc).toMatch(/contr[oô]le d[’']origine|Origin|Referer/i);
    expect(doc).toMatch(/rate.?limit|quota/i);
    expect(doc).toMatch(/test/i);
  });

  it('donne la trajectoire de migration vers les Server Actions', () => {
    expect(doc).toMatch(/Server Actions/i);
    expect(doc).toMatch(/migration progressive|progressive/i);
    // Priorité aux mutations sensibles, comme demandé au constat.
    expect(doc).toMatch(/sensibles/i);
  });

  it('fournit les commandes reproductibles des compteurs cités', () => {
    expect(doc).toMatch(/Get-ChildItem|Select-String|grep/i);
    expect(doc).toMatch(/route\.ts/);
    expect(doc).toMatch(/use client/);
  });
});
