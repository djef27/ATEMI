# ATEMI — Journal de l’audit

Toutes les entrées sont datées et vérifiables par une commande ou un fichier du dossier `docs/audit/`.

## 2026-11-30 — Phase 1 : ouverture de l’audit

- **Action** : vérification de l’état Git puis création de la branche isolée.
  - Avant : branche `fix/saspay-integration`, 53 fichiers suivis modifiés, `src/app/icon.svg` supprimé, `public/icon.svg` non suivi, nombreux fichiers non suivis conservés.
  - Après : branche `audit/hardening-refactor`.
  - Vérification : `git branch --show-current` → `audit/hardening-refactor`.
  - Aucune modification ni suppression des fichiers préexistants.
- **Action** : tentative de relecture des documents d’audit au début de session.
  - Résultat : `docs/audit/AUDIT.md`, `PLAN.md`, `CHANGELOG.md` n’existaient pas. Création de ce dossier.
- **Action** : six audits parallèles en lecture seule (aucun serveur lancé, aucune requête distante, aucune valeur de secret lue).
  - Architecture/configuration : 21 constats (`ARCH-001` … `ARCH-021`).
  - Auth/autorisations : 7 constats (`AUTH-001` … `AUTH-007`).
  - Supabase/RLS : 7 constats (`DB-001` … `DB-007`).
  - API/validation : 10 constats (`API-001` … `API-010`).
  - Paiements/webhooks : 15 constats (`PAY-001` … `PAY-015`).
  - Logique métier : 18 constats (`BIZ-001` … `BIZ-018`).
  - UX/images/SEO/accessibilité : 45 constats (`UX-01` … `UX-45`).
  - Vérification : rapports reçus des six sessions d’audit, consolidés dans `docs/audit/AUDIT.md`.
- **Action** : rédaction des livrables de la Phase 1.
  - Fichiers : `docs/audit/AUDIT.md` (123 constats : 5 CRITIQUE, 32 ÉLEVÉ, 60 MOYEN, 26 FAIBLE), `docs/audit/PLAN.md` (plan priorisé et statuts), `docs/audit/CHANGELOG.md` (present file).
  - Vérification : lecture des trois fichiers après écriture.
- **Non fait** : aucun correctif applicatif, aucune migration SQL appliquée, aucun test/lint/typecheck/build relancé, aucun appel provider, aucun déploiement, aucune rotation de secret, aucune donnée modifiée.
- **Arrêt** : Phase 1 terminée ; attente de la validation du propriétaire avant la Phase 2.

## 2026-11-30 — Phase 2 : lancement de la sécurisation

- **Action** : validation du plan de Phase 1 reçue du propriétaire.
- **Action** : ouverture de cinq chantiers locaux disjoints, sans commit, sans accès production et sans migration appliquée :
  - auth/middleware/CSRF/cron/global-error (`AUTH-002`, `AUTH-003`, `AUTH-006`, `API-008`, `UX-16`) ;
  - API/rate limiting/validation (`API-001`, `API-004` à `API-010`) ;
  - paiements/webhooks/idempotence (`PAY-001` à `PAY-014`, `API-002`, `API-003`) ;
  - configuration/secrets/images/UI (`ARCH-001`, `ARCH-005`, `ARCH-006`, `ARCH-007`, `UX-01`, `UX-25`) ;
  - préparation SQL RLS/rôles non appliquée (`DB-001` à `DB-007`, `AUTH-001`).
- **Règle appliquée** : chaque correction doit être précédée d’un test échouant puis suivie d’un test passant, avec sortie exacte consignée.
- **Résultat des cinq chantiers (tests écrits avant correction, `FAIL` observé, puis `PASS` après correction)** :
  - Auth/middleware : `AUTH-002` (`middleware-active-account.test.ts` : 3 échecs → 4/4 réussite), `AUTH-003`/`API-008` (`auth-origin.test.ts` : 2 échecs → 5/5), `AUTH-006`/`API-007` cron (`cleanup-trash/__tests__/route.test.ts` : 1 échec → 7/7), `UX-16` (`global-error.test.tsx` : 1 échec → 2/2).
  - API : `API-001`/`AUTH-004` (`request-platform-trust.test.ts` : 2 échecs → 4/4), `API-005` (`admin/vendeurs/[id]/__tests__/route.test.ts` : 2 échecs → 2/2), `API-006` (`vendor/__tests__/mutation-rate-limit.test.ts` : 7 échecs → 8/8), `API-004`/`API-007` (`notifications/__tests__/dispatch-security.test.ts` : 4 échecs → 4/4), `API-009` (`content-engine/__tests__/body-validation.test.ts` : 8 échecs → 9/9), `API-010` (`error-disclosure.test.ts` : échec → 2/2).
  - Paiements : `PAY-002` (7 échecs → 7/7), `PAY-005` (2 échecs → 3/3), `API-002` (`payment-initiate-idempotency-replay.test.ts` : échec → 1/1), `API-003` (7 échecs → 8/8), `PAY-012` (module absent → 4/4), `PAY-013` (2 échecs → 5/5), `PAY-001` (3 échecs → 3/3), `PAY-014` (1 échec → 3/3), `PAY-003` (fichier absent → 1/1). total 9 suites / 35 tests au vert.
  - Config/UI : `ARCH-001` (`arch001-secret-artifact.test.ts` : échec → 1/1 ; fichier déplacé hors dépôt sans lecture de son contenu), `ARCH-005` (3 échecs → 5/5), `ARCH-006`/`UX-25` (`image-loader.test.ts` : 9 échecs → 13/13), `ARCH-007` (route absente → 4/4), `UX-01` (`product-gallery.test.tsx` : échec → 1/1).
  - SQL : `DB-001` à `DB-007` + `AUTH-001` (`migration-guard.test.ts` : 12 échecs → 12/12) ; `PAY-003` (`payment-invariants-migration.test.ts` : échec → 1/1). Les deux migrations sont **non appliquées**.
- **Action** : mise à jour des assertions legacy devenues contradictoires (`src/lib/__tests__/security/audit-fixes.test.ts`) pour exiger `VERCEL=1` avant d’accepter `x-vercel-forwarded-for` et pour refléter les gardes strictes `pending_payment` de `PAY-002`.
- **Action** : vérification globale après intégration, sans serveur ni accès distant :
  - `npm run typecheck` → exit 0, aucune erreur.
  - `npm run lint` → `✔ No ESLint warnings or errors`, exit 0 (avertissement de dépréciation de `next lint` uniquement).
  - `npm test -- --runInBand` → `Test Suites: 68 passed, 68 total`, `Tests: 605 passed, 605 total`, `Time: 129.532 s`.
  - `npm run build:clean` → exit 0, build complet généré.
- **Précision sur les commits** : les fichiers source déjà modifiés avant l’audit et également touchés par les correctifs sont commités avec leur état courant ; aucun changement préexistant n’a été écrasé ni supprimé. Les autres fichiers préexistants modifiés/non suivis restent dans l’arbre de travail, inchangés.
- **Non fait / non vérifié** : aucune migration appliquée, aucune RLS modifiée en production, aucun secret affiché ni rotation effectuée, aucune configuration de paiement réel, aucune opération financière, aucun déploiement. L’effet runtime des migrations, le comportement réel des providers et des intégrations tierces restent `NON VÉRIFIÉ` (tests unitaires/mockés uniquement).

## 2026-11-30 — Phase 3 : fiabilité métier

- **Prix/panier** : `BIZ-001` (`full-payment-products.test.ts` : 4 échecs → 4/4 ; `cart-full-payment.test.ts` : 1 échec → 2/2), `BIZ-002`/`PAY-007` (`quote.test.ts` : 5 échecs → 5/5 ; `checkout-quote.test.tsx` : 2 échecs → 2/2), `BIZ-003` (avertissement stock), `BIZ-015` (`fedapay-description.test.ts` : 2 échecs → 2/2), `BIZ-018` (vérification lecture seule, 2/2). Nouvelle route `/api/cart/quote` : aucun montant client accepté, prix relus en DB, `stock_changed` exposé.
- **Statuts/paiements** : `BIZ-007` (`admin business-payment-guard.test.ts` : 3 échecs → 5/5 ; `vendor business-payment-guard.test.ts` : 2 échecs → 3/3), `BIZ-016` (`vendor-transitions.test.ts` : 3 échecs → 4/4), `BIZ-017` (`admin-orders-status-ui.test.tsx` : 3 sélecteurs → 1), `BIZ-006` (`admin-payments-confirm-ui.test.tsx` : 2 échecs → 2/2), `BIZ-014` (`vendor-orders-payment-model-ui.test.tsx` : échec → 1/1). Total 7 suites / 17 tests, régressions ciblées 4 suites / 87 tests.
- **Notifications/contexte** : `BIZ-008` (4 échecs → 4/4), `BIZ-009`/`PAY-009` (2 échecs → 2/2), `BIZ-010` (5 échecs → 6/6), `BIZ-011` (1 échec → 2/2), `BIZ-012` (1 échec → 2/2), `BIZ-013` (2 échecs → 3/3), `BIZ-018` (1 échec → 1/1), `BIZ-003`/`BIZ-004` (2 échecs → 2/2). Commandes groupées : `npx jest src/lib/__tests__/business src/app/api/orders/__tests__/route.test.ts src/lib/__tests__/payment/countries.test.ts --runInBand` → `19 passed / 68 tests` ; `npx jest src/lib/__tests__/security --runInBand` → `36 passed / 403 tests`.
- **Migration SQL préparée** : `supabase/migrations/20261130140000_phase3_business_invariants.sql` (réservation de stock 30 min, restauration atomique `FOR UPDATE`, notifications `full_payment`, `orders.country`, RPC `create_order_with_country`). **Non appliquée** ; aucun cron externe créé.
- **Non fait / non vérifié** : `BIZ-005` (`COUNT(DISTINCT vendor_id)` côté base), effets SQL réels, appel provider, email réel, contenu des zones de livraison en base.

## 2026-11-30 — Phase 4 : UX et accessibilité

- **Navigation/images** : `UX-09`, `UX-30`, `UX-11`, `UX-12`, `UX-13`, `UX-14`, `UX-22`, `UX-26`, `UX-23`, `UX-27`, `UX-31`, `UX-32` — 26 nouveaux tests `phase4-*.test.tsx` au vert après échec initial ; `product-gallery.test.tsx` (Phase 2) reste vert. `docs/audit/IMAGES.md` créé avec inventaire et licences déclarées `NON VÉRIFIÉES`.
- **Messages/états** : `UX-15`, `UX-17`, `UX-18`, `UX-19`, `UX-20`, `UX-21`, `UX-23`, `UX-28`, `UX-29` — 9 suites / 22 tests au vert (`npx jest --runTestsByPath … --runInBand`) ; lint sans erreur.
- **Compléments** : `UX-03` pages légales (2 échecs → 2/2), `UX-18` catalogue (2 échecs → 2/2), `UX-17` spinners vendeur/admin (2 échecs → 2/2), `UX-21` suivi (2 échecs → 2/2), `UX-42` images similar products (1 échec → 2/2), `UX-39` retrait des hôtes Unsplash/Pexels de `next.config.mjs` et du loader (tests `image-loader.test.ts` et `arch005-security-headers.test.ts` adaptés, 7/7), `UX-40` doc `PRODUCTION_READINESS.md` corrigée (2 échecs → 2/2). Commande groupée : 10 suites / 40 tests au vert.
- **Non fait / non vérifié** : rendu navigateur réel, captures 320/768/1440 px, Lighthouse, preuves matérielles des licences, `UX-35` (tri serveur), `UX-36` (hydratation), `UX-37`/`UX-38` (double palette).

## 2026-11-30 — Phase 5 : SEO et métadonnées

- **Commande** : `npx jest --runTestsByPath src/lib/__tests__/seo/robots.test.ts src/lib/__tests__/seo/canonical.test.ts src/lib/__tests__/seo/breadcrumbs.test.tsx src/lib/__tests__/seo/sitemap.test.ts src/lib/__tests__/seo/product-jsonld.test.tsx src/lib/__tests__/seo/product-query-cache.test.ts --runInBand` → `6 passed / 18 tests`.
- **Corrections** : `UX-02`/`UX-07` robots (formes avec et sans slash, `/suivi`), `UX-03` canonical accueil/catalogue/fiche/pages légales, `UX-04` fil d’Ariane absolu via `getAppUrl()`, `UX-05` suppression des URL `?category=` du sitemap, `UX-06` JSON-LD `Product` (XOF, prix, disponibilité), `UX-34` `unstable_cache` partagé entre `generateMetadata` et la page.
- **Non fait / non vérifié** : `robots: noindex` dans les 7 pages sensibles (composants client, restructuration conflictuelle), canonical global hérité, déduplication Data Cache en exécution réelle.

## 2026-11-30 — Phase 6 : validation finale et dépendances

- **Action** : correction du test `phase4-ux32-admin-polling.test.tsx` (types explicites `QueryStub`/`ChannelStub`) ; `npm run typecheck` → exit 0, aucune erreur.
- **Action** : `npm audit --json` → 10 vulnérabilités (1 critique, 2 élevées, 7 modérées) ; `npm audit fix --dry-run` puis `npm audit fix` → Next 15.5.27 → 15.5.29, follow-redirects, minimatch, ESLint et PostCSS corrigés ; il reste **1 vulnérabilité élevée `zod <4.6.6`** dont le correctif est une version majeure, non appliquée. Aucune valeur de secret exposée.
- **Action** : `npm audit fix` a mis à jour `package-lock.json` ; `package.json` conserve les scripts de dev préexistants. Aucune migration ni dépendance majeure ajoutée.
- **Action** : scan de secrets sur 971 fichiers → 2 correspondances, uniquement dans un commentaire de détection de jetons des skills Vercel (`route-normalize.mjs`) ; aucun secret réel trouvé ni affiché.
- **Action** : `.env.example` complété (`CRON_SECRET` obligatoire en déployé, `ALLOW_UNAUTHENTICATED_CRON_LOCALLY` local uniquement, `VERCEL=1`, refus mock/sandbox en live).
- **Action** : correction d’une erreur TypeScript dans `phase4-ux32-admin-polling.test.tsx` (types explicites `QueryStub`/`ChannelStub`), puis extraction de `buildProductJsonLd` hors du module de route `src/app/products/[slug]/page.tsx` vers `src/lib/seo/product-jsonld.ts` (Next.js n’autorise pas cet export dans une page). `npm run typecheck` → exit 0.
- **Validation finale** : `npm run lint` → `✔ No ESLint warnings or errors` (exit 0) ; `npm test -- --runInBand --silent` → `Test Suites: 121 passed, 121 total`, `Tests: 742 passed, 742 total`, `Time: 276.806 s` (exit 0) ; `npm run build:clean` → `Compiled successfully`, route `/products/[slug]` générée en SSG, `EXIT_CODE=0`. Aucun serveur laissé en cours d’exécution.
- **Commits atomiques** (du plus ancien au plus récent) : `f3550cc` prix/panier/devis, `e033913` statuts/commandes, `cc799d7` notifications/contexte + migration SQL non appliquée, `c47d239` messages/états accessibles, `50ea64b` navigation/images accessibles, `7b6fced` SEO/métadonnées, puis un dernier commit docs/config/dépendances. Chaque lot peut être annulé individuellement par `git revert <hash>` ; aucun push n’a été effectué. Les modifications préexistantes non liées à l’audit restent non indexées dans l’arbre de travail.

## 2026-12-01 — Phase 7 : items restants de l’audit

Méthode identique pour chaque lot : test écrit d’abord, **échec rouge observé**, correctif, puis test au vert. Aucun secret affiché, aucune migration appliquée, aucun déploiement, aucun push.

- **BIZ-005** : `src/lib/__tests__/business/biz005-create-order-distinct-vendors.test.ts` → 5 échecs `ENOENT` ; migration préparée `supabase/migrations/20261201090000_biz005_create_order_distinct_vendors.sql` (corps intégral de `20260930000000` lignes 166-663 repris, `v_vendor_ids uuid[]`, garde `if not (v_lines.vendor_id = any(v_vendor_ids)) then`, GRANT/REVOKE identiques, UTF-8 sans BOM) → 5/5 verts. **Non appliquée**.
- **ARCH-004** : `src/lib/__tests__/security/arch004-server-only-guard.test.ts` → rouge ; `import 'server-only'` en tête de `src/lib/supabase/server.ts`, `src/server-only.d.ts` (Next utilise son alias interne, le paquet npm n’est pas installé), mapper Jest → 4/4 verts. Aucun `'use client'` n’importe le module.
- **UX-37/UX-38** : `src/lib/__tests__/design/design-doc-code-consistency.test.ts` → 5 échecs (dont deux bugs de regex du test, corrigés) ; `docs/design/CREDITS.md` et `docs/design/DESIGN-SYSTEM.md` alignés sur le code (Google Fonts via `<link>` conservé, `atemi-forest` = `#252A27`) → 7/7 verts.
- **ARCH-003** : `src/lib/__tests__/architecture/arch003-server-actions-doc.test.ts` → rouge `ENOENT` (TS1160 corrigé : `**/` fermait un commentaire) ; `docs/audit/ARCHITECTURE.md` créé (44 Route Handlers, 0 `'use server'`, 60 fichiers `'use client'`, 60 `fetch(` ; raisons, inconvénients, migration progressive, limites ; section UX-36) → 5/5 verts.
- **UX-10** : `src/lib/__tests__/a11y/phase4-ux10-product-grid-carousel.test.ts` → 4 échecs ; `src/components/home/ProductGrid.tsx` (barre visible, `role="region"`, `aria-label`, `tabIndex={0}`, `focus-visible:` ring, indication mobile « Faites glisser », `snap-x` conservé) → 5/5 verts.
- **UX-35** : `src/lib/__tests__/business/ux35-sales-ranking.test.ts` → 5 échecs ; `src/lib/catalog/sales-ranking.ts` (RPC `product_sales_counts`, repli `order_items`, jamais d’exception), migration préparée `20261201100000_ux35_product_sales_counts.sql` (`SECURITY DEFINER`, `search_path = ''`, plafond 1000, PUBLIC révoqué, anon/authenticated/service_role seulement), `src/app/products/page.tsx` mis à jour → 5/5 verts. Constat documenté : le tri précédent lisait `order_items` sous RLS, silencieusement invisible pour un anonyme. SQL réel **NON VÉRIFIÉ**, migration **NON APPLIQUÉE**.
- **UX-36** : `src/lib/__tests__/architecture/ux36-mes-commandes-ssr.test.ts` → 4 échecs ; `src/app/mes-commandes/page.tsx` converti en Server Component (`createServerSupabaseClient`, `auth.getUser()`, redirection serveur, requête avant rendu, plus de spinner) → 5/5 verts. Cinq autres zones documentées `NON FAIT` (îlots client nécessaires) dans `ARCHITECTURE.md`.

- **Validation globale** : `npm run typecheck` → exit 0 ; `npm run lint` → `✔ No ESLint warnings or errors` (exit 0) ; `npm test -- --runInBand --silent` → **128 suites / 778 tests réussis** (500,721 s). Premier `npm run build:clean` lancé pendant que le code était encore modifié, avec un `next dev` préexistant partageant `.next` → `✓ Compiled successfully` puis `unhandledRejection Cannot find module './5611.js'`, `EXIT=1` (artefact de compilation concurrente, pas une erreur de typage). Relance à froid sans modification de source : `✓ Compiled successfully`, routes générées, **`EXIT=0`**. L’unique vulnérabilité `zod <4.6.6` reste ouverte (correctif majeur non appliqué).
- **Commits atomiques** (du plus ancien au plus récent) : `c0d9d65` BIZ-005, `472fdf7` ARCH-004, `dd13690` UX-37/38, `55e0b8b` ARCH-003, `990149a` UX-10, `85ddd3c` UX-35, `9196eac` UX-36, puis un dernier commit de mise à jour des documents d’audit. Chaque lot est réversible par `git revert <hash>` ; aucun push.
- **Documents mis à jour** : `docs/audit/AUDIT.md` (section 8 et lignes d’items), `docs/audit/PLAN.md` (Phases 3 à 7 + autorisations), `docs/audit/CHANGELOG.md` (cette entrée).
- **Non fait / non vérifié** : application des deux migrations, RLS et privilèges réels, providers de paiement, rendu navigateur/Lighthouse/captures, licences d’images, rotation du secret `service_role`, déploiement.

## 2026-12-02 — Fusion Velvety × ATEMI (jetons + pages clés)

Base : capture Figma « Velvety — Beauty and Wellness Website UI Kit ». Le modèle ne pouvant pas lire une image, le contenu a été extrait par OCR local (Windows.Media.Ocr) : palette verte, police IvyMode Light absente, conditions du kit « à adapter avant publication ». Périmètre validé avec le propriétaire : **design tokens + pages clés**, typographie par une **serif ouverte**.

- **Méthode** : test écrit d’abord (`src/lib/__tests__/design/velvety-fusion.test.ts`), **rouge observé** : 1 échec sur 13 — assertion trop large du test lui-même (`not.toMatch(/next\/font/)` tenait compte d’un commentaire), corrigée puis **13/13 verts**.
- **Jetons** (`src/app/globals.css`) : `--atemi-sage: #d2ddbf` (seule valeur relevée sur la capture), `--atemi-sage-surface: #eef2e6`, `--atemi-sage-text: #3f4f3c` (dérivés locaux), variables RGB associées ; mappés dans `tailwind.config.ts` sans littéral. Contrastes calculés dans le test : sage-text/ivoire ≥ 4,5:1, sage-text/surface ≥ 4,5:1, charbon/sage ≥ 4,5:1, et garde « sage jamais utilisé comme texte sur ivoire ».
- **Typographie** : `--font-atemi-serif: 'Fraunces'` + pile `atemiSerif`, chargée par une seconde feuille Google Fonts dans `src/app/layout.tsx` (URL vérifiée en ligne : renvoie bien les poids 500/600/700). IvyMode Light écartée : licence commerciale `NON VÉRIFIÉE`.
- **Pages clés** : hero d’accueil (titre Fraunces, filet/surbrillance sage sur fond forêt), en-têtes de section (`SectionHeader`, uniquement utilisé par l’accueil), hero du catalogue (`bg-atemi-sage-surface` + Fraunces), titre de fiche produit (Fraunces).
- **Docs** : `docs/design/DESIGN-SYSTEM.md` (3 jetons documentés avec valeurs identiques au code, Fraunces/OFL, règle « vert pour les actions » corrigée en charbon+sage), `docs/design/CREDITS.md` (Fraunces créditée, origine Velvety déclarée : **aucun asset copié**, conditions du kit `NON VÉRIFIÉES`).
- **Validations** : `npm run typecheck` → exit 0 ; `npm run lint` → `✔ No ESLint warnings or errors` ; `npx jest src/lib/__tests__/design` → 2 suites / 20 tests (fusion 13 + cohérence doc 7) ; tests ciblés hero/catalogue → 2 suites / 7 tests ; `npm test -- --runInBand --silent` → **129 suites / 791 tests réussis** (331 s). `npm run build:clean` : première tentative tuée à 900 s (délai dépassé, aucune sortie exploitable), relance avec un délai de 30 min → **`EXIT=0`**, compilation et génération des routes complètes.
- **Non fait / non vérifié** : rendu navigateur (captures visuelles de la fusion), Lighthouse, licences des images du kit, application du reste du périmètre (espaces compte/vendeur/admin, checkout).

## 2026-12-03 — Déploiement preview sur Vercel (compte du propriétaire)

Demande explicite du propriétaire : pousser sur GitHub puis déployer sur son compte Vercel. **Aucune mise en production** (règle preview par défaut respectée).

- **Push GitHub** : branche `audit/hardening-refactor` poussée sur `https://github.com/djef27/ATEMI.git` (`git push` EXIT=0). Trois correctifs de build ajoutés en chemin, chacun nécessaire à un clone propre :
  - `607bcad` : modules `src/lib/api-response.ts` et `src/lib/atemi-public-routes.ts` importés par du code tracké depuis `f3550cc` mais jamais committés (clone propre = `Module not found`), avec leurs tests (4/4).
  - `aeaec42` : `StorySection`, `PromoBanner`, `CtaSection` (HEAD) utilisaient `<Image src="https://images.unsplash.com/...">` — rejetés par le loader custom (hôte Supabase uniquement) **et** bloqués par la CSP `img-src` → prerender de `/` en échec. Versions sans URL distante déjà dans l'arbre de travail, committées telles quelles.
  - `ef73c39` + `21e04d5` : SVG présents sur disque mais non suivis (`public/images/placeholders/*`, `public/images/editorial/*`) → 404 sur clone propre, alors que `category-imagery.ts` et les pages `/cart`, `/checkout` les référencent.
  - Contrôle : script de vérification de tous les chemins d'assets locaux référencés dans `src/` à HEAD → les seuls manquants restants (`product-a.png`, `product-b.png`, `robe.jpg`) ne servent que dans des tests (fausses données).
- **Projet Vercel** : équipe `atemi1` (hobby), projet `ecommerce-boutique` (`prj_OaAMFlwmx2PDZJnaGWxKZ4IAXNTP`), dépôt GitHub connecté (build automatique au push, branche `master` par défaut du repo). Ancien lien `.vercel` (équipe inaccessible) conservé dans `.vercel.bak/`. `.vercelignore` durci (`8ae1b1a`) : vérifié en build (`Removed 603 ignored files`), aucun `.env*`, dump SQL, log ni outil d'audit téléversé.
- **Variables d'environnement** : les 34 variables de `.env.production` ajoutées sur les cibles `production` **et** `preview` via `vercel env add` (33 OK ; `NEXT_PUBLIC_CONTACT_EMAIL` source vide → retirée pour laisser le fallback par défaut s'appliquer). Valeurs transitées par fichier temporaire, jamais affichées. `vercel env ls` : 34 noms, valeurs `Config`/`Hidden` (chiffrement Vercel).
- **Correctifs de build observés (rouge → vert)** : build n°1 `Module not found: @/lib/api-response` → `607bcad` ; build n°2 `Supabase is not configured` (env vars absentes) → ajout des variables ; build n°3 `Remote image host is not allowed` au prerender de `/` (Unsplash) → `aeaec42` ; build n°4 **READY** puis 404 sur SVG non suivis → `ef73c39`, `21e04d5`. Reproduction locale du build Vercel (worktree détaché + variables `.env.production`) : `npx next build` **EXIT=0** avant chaque push.
- **Protection** : previews protégées par SSO par défaut (`ssoProtection: all_except_custom_domains`), bloquant toute consultation. Avec l'accord du propriétaire (question posée, option « Désactiver la protection SSO » choisie) : `vercel project protection disable ecommerce-boutique --sso` → `ssoProtection: null` (vérifié). `gitForkProtection` toujours actif.
- **Déploiement preview final** : build `dpl_FNayPDntr6uZVuj8wbMGB68QbWQm` sur `21e04d5` → **READY**, alias `ecommerce-boutique-git-audit-hardening-refactor-atemi1.vercel.app`, URL `https://ecommerce-boutique-aye01auyk-atemi1.vercel.app`. Vérifications HTTP : `/` 200 (titre « Atémi — La marketplace des talents africains », Fraunces présent), `/cart`, `/products`, `/icon.svg` et les 4 SVG d'illustration → **200 partout**. Rendu navigateur : capture conforme à la fusion Velvety (serif Fraunces, fond forêt, accent corail, bouton sage) ; console : **zéro erreur applicative**, seul le script de feedback `vercel.live` est bloqué par notre propre CSP (attendu sur les previews).
- **Non fait / non vérifié** : mise en production (`vercel --prod`), domaine DNS, migrations et RLS, rotation du `service_role`, Lighthouse complet, licences des images du kit.

## 2026-12-03 — Remédiation locale complémentaire

- **Dépendances** : `cross-spawn` mis à jour en `7.1.2`, `ws` en `8.23.1`, Zod en `4.6.7`; `npm audit` → **0 vulnérabilité**.
- **Compatibilité Zod 4** : remplacement des options d’erreur Zod 3 par `error`, adaptation de `z.record` et utilisation de `guid()` pour préserver l’acceptation des identifiants UUID PostgreSQL non versionnés comme avant la mise à niveau. Test de validation ajouté pour conserver le message client attendu.
- **Test Checkout** : mock de `/api/cart/quote` ajouté dans le test qui échouait; le test ciblé passe (5/5).
- **CI/lint** : CI alignée sur Node 22, timeout augmenté, audit npm ajouté; script de lint passé de `next lint` déprécié à `eslint src`.
- **Direction artistique** : documentation harmonisée autour d’une base charbon/ivoire, de la terracotta et du sable, avec la sauge réservée aux accents et surfaces limitées.
- **Validation locale** : `npm run typecheck` (0), `npm run lint` (0), `npm test -- --runInBand --silent` (**129 suites / 792 tests**), `npm audit` (**0 avis**) et `npm run build` (**0**, 86 pages statiques et routes API générées).
- **Non fait / non vérifié** : aucune migration Supabase appliquée, aucune rotation de secret, aucun test de paiement réel, aucune mise en production.

## 2026-12-03 — Publication des correctifs locaux

- **Commit applicatif** : `4ac8b2b` — `fix: harden ATEMI validation and storefront updates`.
- **Synchronisation** : après `git fetch origin`, la branche locale était en avance d’un commit et sans retard; `git push` a publié `audit/hardening-refactor` sur `origin` avec succès, sans réécriture d’historique.
- **Exclusions** : les journaux de session locaux `.omo/` sont ignorés; `install-windows.ps1` (script d’installation Hex, sans lien avec ATEMI) a été laissé non suivi et non publié.
- **Déploiement** : aucune commande de déploiement manuel ni mise en production effectuée. Un éventuel déploiement Preview automatique déclenché par GitHub n’a pas été vérifié.
- **CI GitHub** : le premier push ne déclenchait pas le workflow car seuls `main`, `master` et `develop` étaient filtrés. Le motif `audit/**` a été ajouté; vérifier le run déclenché par le prochain push.

## À consigner lors des phases suivantes

Pour chaque correctif : ID du constat, criticité, fichiers modifiés, test ajouté, commande de vérification exacte et sortie observée, puis statut dans `PLAN.md`.
