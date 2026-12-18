# ATEMI — Choix d’architecture : mutations via Route Handlers (ARCH-003)

**Statut : documenté le 2026-12-01** dans le cadre de l’audit (branche `audit/hardening-refactor`). Ce document répond au constat `ARCH-003` : aucune Server Action (`use server` absent de `src/`), les routes API et les Client Components portent toutes les mutations via `fetch` navigateur. L’action demandée était « documenter le choix, migrer progressivement les mutations sensibles vers des Server Actions » : la première partie est faite ici, la seconde est décrite en trajectoire, sans réécriture dans ce lot.

## Constat mesuré (2026-12-01)

| Mesure | Valeur |
|---|---|
| Route Handlers du dossier `src/app/api` (fichiers `route.ts`) | 44 |
| Directives `'use server'` dans `src/` | 0 |
| Fichiers `'use client'` dans `src/` | 60 |
| Appels `fetch(` dans ces fichiers | 60 |

Reproduction (PowerShell) :

```powershell
(Get-ChildItem src\app\api -Recurse -Filter route.ts | Measure-Object).Count
Select-String -Path (Get-ChildItem src -Recurse -Include *.ts,*.tsx -File | ForEach-Object FullName) -Pattern "'use server'" -SimpleMatch
```

Reproduction (bash) : `grep -rn "'use server'" src --include='*.ts*'`.

## Choix en vigueur

Toute mutation (création, mise à jour, suppression, paiement, envoi de notification) passe par une Route Handler Next.js dans `src/app/api`, appelée depuis le navigateur par `fetch`. Aucune Server Action n’est utilisée.

### Raisons du choix (à conserver)

1. **Validation centralisée et testée** : chaque route valide son corps avec un schéma Zod dédié et renvoie une erreur normalisée (`api-response`) ; les suites de tests ciblent ces routes (`src/app/api/**/__tests__`).
2. **Contrôle d’origine, authentification et quotas en un seul point** : `withAdminAuth`, rate limit par utilisateur/vendeur et vérification `Origin`/`Referer` sont appliqués dans la route, indépendamment du composant qui appelle.
3. **Un seul point d’appel pour tous les canaux** : navigateur, webhooks de paiement et cron (`CRON_SECRET`) réutilisent les mêmes handlers et les mêmes invariants métier.
4. **Réversibilité** : basculer une mutation vers une Server Action se fait route par route, sans changer le contrat JSON existant.

### Inconvénients assumés

- Un aller-retour HTTP supplémentaire par rapport à une Server Action (le rendu serveur pourrait muter directement).
- La validation n’est pas réutilisée automatiquement côté composant : elle doit être importée explicitement des deux côtés.
- Les erreurs sont reconstruites par le client à partir des réponses JSON.

## Trajectoire : migration progressive vers des Server Actions

Aucune Server Action n’a été écrite dans le cadre de cet audit : la règle « test échouant puis test vert » et l’absence de couverture E2E exécutée renderaient une réécriture hasardeuse. La migration se fera progressivement, avec ces règles :

1. **Priorité aux mutations sensibles** : changements de statut de commande, confirmation de paiement (admin/vendeur), mise à jour de prix/stock, opérations du content engine.
2. **Règles par mutation basculée** : même schéma Zod importé côté serveur ; contrôle d’origine conservé (une Server Action s’exécute dans le contexte de la requête : vérifier `Origin`/`Referer` contre l’URL publique) ; aucun secret ni clé `service_role` dans un module importé par un Client Component (voir `ARCH-004`) ; test échouant puis test vert pour chaque bascule ; la route existante reste en place jusqu’à ce que tous les appels soient migrés, pour éviter deux sources de vérité.
3. **Hors périmètre de cet audit** : la réécriture de `checkout` et des espaces compte, vendeur et administration nécessite des tests E2E exécutés et une validation du propriétaire.

## UX-36 — récupération initiale côté serveur

**Statut au 2026-12-01** : `src/app/mes-commandes/page.tsx` a été converti en Server Component — session lue dans les cookies (`createServerSupabaseClient`), redirection serveur sans session, requête `orders` exécutée avant le premier rendu, plus de spinner ni de `useEffect`. Test : `src/lib/__tests__/architecture/ux36-mes-commandes-ssr.test.ts`.

Zones restantes du constat, **NON FAIT** (justification) :

| Zone | Raison |
|---|---|
| `src/app/mon-compte/page.tsx` | formulaires profil et mot de passe (`useState`, `onClick`) : conversion possible uniquement en découpage serveur + îlot client |
| `src/app/suivi/page.tsx`, `src/app/recu/page.tsx` | états d’affichage et actions (respectivement 3 et 4 `useState`, des `onClick`) : même découpage requis |
| `src/app/admin/layout.tsx` | 4 `onClick` (menu, actions) : îlot client nécessaire |
| `src/app/vendor/layout.tsx` | `usePathname` pour l’état actif de la navigation : îlot client nécessaire |

Trajectoire pour ces zones : extraire la récupération initiale dans un composant serveur parent (page ou `layout.tsx`) qui transmet les données aux îlots clients, avec un test échouant puis vert pour chaque zone, puis validation E2E. Cette réécriture n’est pas incluse dans ce lot : aucun test navigateur n’a été exécuté pendant l’audit et elle toucherait des espaces sensibles (compte, administration).

## Limites de ce document

- Les compteurs ci-dessus sont un instantané daté : toute évolution du code les rend obsolètes, il faut les recenser à nouveau avant de s’y référer.
- Le comportement d’une mutation écrite en Server Action reste `NON VÉRIFIÉ` tant qu’aucune n’existe : rien n’est affirmé sur son exécution réelle en base ou en navigateur.
