import fs from 'fs';
import path from 'path';

/**
 * UX-36 — hydratation : la récupération initiale de « mes commandes » doit se
 * faire côté serveur.
 *
 * Le constat : `src/app/mes-commandes/page.tsx` était un Client Component qui
 * créait un client Supabase navigateur, affichait un spinner puis lançait la
 * requête dans un `useEffect` — l'affichage utile attendait le JavaScript.
 *
 * Correction : page serveur (`async`, sans `'use client'`), session lue dans
 * les cookies, redirection serveur si non connecté, requête SQL exécutée avant
 * le premier rendu.
 *
 * Les autres espaces du constat (`mon-compte`, `suivi`, `recu`,
 * `admin/layout`, `vendor/layout`) comportent des interactions client
 * (onClick/useState) : leur conversion exige un découpage composant serveur +
 * îlot client et reste documentée dans `docs/audit/ARCHITECTURE.md`.
 */
const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('UX-36 — mes commandes rendu côté serveur', () => {
  const page = read('src/app/mes-commandes/page.tsx');

  it('la page n’est plus un Client Component', () => {
    expect(page).not.toMatch(/^\s*'use client';?\s*$/m);
    expect(page).toMatch(/export default async function/);
  });

  it('elle lit la session côté serveur et redirige sans session', () => {
    expect(page).toMatch(
      /import \{ createServerSupabaseClient \} from ['"]@\/lib\/supabase\/server['"]/
    );
    expect(page).toMatch(/import \{ redirect \} from ['"]next\/navigation['"]/);
    expect(page).toMatch(/auth\.getUser\(\)/);
    expect(page).toMatch(/redirect\('\/login\?redirect=\/mes-commandes'\)/);
  });

  it('elle n’utilise plus de client Supabase navigateur ni d’hydratation', () => {
    expect(page).not.toMatch(/@\/lib\/supabase\/client/);
    expect(page).not.toMatch(/useEffect\(/);
    expect(page).not.toMatch(/useState</);
    expect(page).not.toMatch(/Loader2/);
  });

  it('elle interroge toujours orders côté serveur, triées par date décroissante', () => {
    expect(page).toMatch(/\.from\('orders'\)/);
    expect(page).toMatch(/\.order\('created_at', \{ ascending: false \}\)/);
    expect(page).toMatch(/\.eq\('customer_id', user\.id\)/);
  });

  it('le document d’architecture décrit les zones restantes de UX-36', () => {
    const doc = read('docs/audit/ARCHITECTURE.md');
    expect(doc).toMatch(/UX-36/);
    expect(doc).toMatch(/mes-commandes/);
    expect(doc).toMatch(/mon-compte/);
    expect(doc).toMatch(/îlot client|ilot client/);
  });
});
