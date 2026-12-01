import fs from 'fs';
import path from 'path';

/**
 * ARCH-004 — garde statique sur l'exposition du client `service_role`.
 *
 * `src/lib/supabase/server.ts` expose `createAdminSupabaseClient()` qui lit
 * `SUPABASE_SERVICE_ROLE_KEY`. Le module doit être marqué `server-only` :
 * Next.js échoue alors au build si un Client Component l'importe, au lieu de
 * laisser le secret entrer dans le bundle navigateur.
 *
 * Ce test vérifie statiquement (1) la présence de la marque et (2) qu'aucun
 * fichier `use client` n'importe le module. Il ne prouve pas le contenu du
 * bundle produit : le build de validation (`npm run build:clean`) reste la
 * preuve complémentaire.
 */
const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

const listSourceFiles = (dir: string, acc: string[] = []): string[] => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listSourceFiles(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      acc.push(full);
    }
  }
  return acc;
};

describe('ARCH-004 — garde server-only sur le client service_role', () => {
  it('src/lib/supabase/server.ts importe server-only', () => {
    const source = read('src/lib/supabase/server.ts');
    expect(source).toMatch(/^import ['"]server-only['"];$/m);
  });

  it('aucun Client Component n’importe le module serveur Supabase', () => {
    const files = listSourceFiles(path.join(process.cwd(), 'src'));
    const offenders = files.filter((file) => {
      const source = fs.readFileSync(file, 'utf8');
      return (
        /^\s*'use client';?\s*$/m.test(source) &&
        /from ['"]@\/lib\/supabase\/server['"]/.test(source)
      );
    });
    expect(offenders).toEqual([]);
  });

  it('aucun Client Component ne référence la clé service_role', () => {
    const files = listSourceFiles(path.join(process.cwd(), 'src'));
    const offenders = files.filter((file) => {
      const source = fs.readFileSync(file, 'utf8');
      return (
        /^\s*'use client';?\s*$/m.test(source) &&
        /SUPABASE_SERVICE_ROLE_KEY/.test(source)
      );
    });
    expect(offenders).toEqual([]);
  });

  it('la clé service_role n’apparaît dans aucune variable NEXT_PUBLIC_', () => {
    const files = listSourceFiles(path.join(process.cwd(), 'src'));
    const offenders = files.filter((file) =>
      /NEXT_PUBLIC_[A-Z0-9_]*(SERVICE_ROLE|SECRET|PRIVATE)[A-Z0-9_]*/.test(
        fs.readFileSync(file, 'utf8')
      )
    );
    expect(offenders).toEqual([]);
  });
});
