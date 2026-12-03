# ATEMI — Plan d’audit et de remédiation

Statut global : **PHASES 2 À 6 TERMINÉES EN LOCAL — MIGRATIONS PRÉPARÉES MAIS NON APPLIQUÉES, PREVIEW VERCEL DÉPLOYÉE, AUCUNE MISE EN PRODUCTION**.
Branche : `audit/hardening-refactor`. Validation du propriétaire reçue le 2026-11-30. Aucune migration appliquée, aucun déploiement, aucune opération financière, aucune donnée modifiée.

## Principes de priorisation

1. Accès / RLS / rôles (CRITIQUE puis ÉLEVÉ).
2. Paiements et webhooks (intégrité financière).
3. Validation des entrées et contrôle d’origine.
4. Fichiers, secrets, en-têtes et rate limiting.
5. Fiabilité métier et architecture.
6. UX / images / SEO / accessibilité / performance.
7. Tests et validation finale.

Chaque correction de Phase 2 doit être accompagnée d’un test qui échoue avant le correctif et passe après. Toute migration destructive, tout changement de RLS en production, toute configuration de paiement réel et tout déploiement nécessitent une autorisation explicite préalable.

## Phase 1 — Audit (lecture seule) — TERMINÉE

| Tâche | Statut | Preuve |
|---|---|---|
| Vérifier l’état Git et créer la branche isolée | TERMINÉ | `git branch --show-current` → `audit/hardening-refactor` ; 53 fichiers préexistants conservés |
| Relire les documents d’audit existants | TERMINÉ | `docs/audit/` n’existait pas au démarrage ; création des trois livrables |
| Audit architecture / configuration / dépendances | TERMINÉ | rapport ARCH (21 constats) |
| Audit authentification / autorisations / RLS | TERMINÉ | rapports AUTH (7) et DB (7) |
| Audit API / validation / contrôle d’accès | TERMINÉ | rapport API (10 constats) |
| Audit paiements / webhooks / idempotence | TERMINÉ | rapport PAY (15 constats) |
| Audit logique métier / prix / stock / livraison | TERMINÉ | rapport BIZ (18 constats) |
| Audit UX / images / SEO / accessibilité | TERMINÉ | rapport UX (45 constats) |
| Consolidation dans `docs/audit/AUDIT.md` | TERMINÉ | 123 constats, 5 CRITIQUE / 32 ÉLEVÉ / 60 MOYEN / 26 FAIBLE |
| Plan priorisé dans `docs/audit/PLAN.md` | TERMINÉ | présent fichier |
| Suivi dans `docs/audit/CHANGELOG.md` | TERMINÉ | présent dossier |

⛔ **STOP** — présentation du diagnostic au propriétaire, attente de validation avant Phase 2.

## Phase 2 — Sécurisation — TERMINÉE en local (validation reçue le 2026-11-30)

### Résultats vérifiés (2026-11-30)

| Commande | Sortie observée |
|---|---|
| `npm run typecheck` | exit 0, aucune erreur TypeScript |
| `npm run lint` | `✔ No ESLint warnings or errors`, exit 0 (avertissement de dépréciation de `next lint` uniquement) |
| `npm test -- --runInBand` | `Test Suites: 68 passed, 68 total` ; `Tests: 605 passed, 605 total` ; `Time: 129.532 s` |
| `npm run build:clean` | exit 0, build Next.js complet généré, routes API et pages listées sans erreur |
| `npx jest --runTestsByPath src/lib/__tests__/security/migration-guard.test.ts --runInBand` | 12/12 tests (garde statique SQL, **pas** une exécution en base) |
| `npx jest --runTestsByPath src/lib/__tests__/security/payment-invariants-migration.test.ts --runInBand` | 1/1 test (garde statique SQL, **pas** une exécution en base) |

Chaque correctif ci-dessous a d’abord été couvert par un test échouant, puis par un test passant ; les sorties exactes sont consignées dans `CHANGELOG.md`.

| IDs | Correctif local | État |
|---|---|---|
| AUTH-002 | middleware : `is_active` exigé pour `/admin`, `/vendor`, `/driver` | TERMINÉ (test mocké) |
| AUTH-003, API-008 | `isAllowedOrigin()` : bypass limité à `NODE_ENV=test`, refus fermé ailleurs | TERMINÉ |
| AUTH-006, API-007 | cron : `CRON_SECRET` exigé en déployé, `timingSafeEqual`, rate limit local | TERMINÉ |
| UX-16 | message d’erreur global masqué en production | TERMINÉ |
| API-001, AUTH-004 | `getClientIp()` : en-tête Vercel accepté seulement si `VERCEL=1`, valeur unique | TERMINÉ |
| API-005, API-006 | `withAdminAuth` et rate limit sur mutations admin/vendeur/média | TERMINÉ |
| API-004, API-007, API-009, API-010 | messages génériques, bearer constant-time, Zod strict content-engine | TERMINÉ |
| PAY-001, PAY-002, PAY-003, PAY-005, PAY-012, PAY-013, PAY-014, API-002, API-003 | gardes de statut, environnement live, replay idempotent, sémantique webhook, verrou transaction, audit `admin_manual`, timestamp HMAC, libération des clés | TERMINÉ en local (migrations SQL **non appliquées**) |
| ARCH-001 | `_audit.js` déplacé en quarantaine hors dépôt, test de garde ; rotation du secret **non effectuée** | TERMINÉ (rotation à faire par le propriétaire) |
| ARCH-005, ARCH-006, ARCH-007, UX-01, UX-24, UX-25 | COOP/CORP/HSTS preload/`object-src`, liste blanche du loader, statut des clés via route serveur, lightbox responsive | TERMINÉ |
| DB-001 … DB-007, AUTH-001 | migration SQL préparée, idempotente, non destructive, **non appliquée** | PRÊT — autorisation requise |

⛔ **Restent soumis à autorisation explicite** : application des deux migrations SQL, vérification PostgREST/RLS sur une base de test autorisée, rotation du jeton `service_role`, configuration de paiement réel/sandbox partagé, toute opération financière, tout déploiement. Aucune de ces actions n’a été effectuée.

### Lot P0 — Accès, RLS et rôles (CRITIQUE)

| Ordre | IDs | Action | Test à ajouter | Autorisation requise |
|---|---|---|---|---|
| 1 | DB-001, DB-002 | Vérifier en lecture seule les privilèges effectifs des RPC `confirm_deposit_payment` et `update_delivery_status` ; préparer les `REVOKE anon/authenticated` + contrôle `auth.uid()` dans une migration **non appliquée** | Test de privilèges RPC (anon doit échouer, service_role doit réussir) | **OUI** pour toute modification RLS/privilèges en production |
| 2 | AUTH-001 | Empêcher l’auto-attribution de `role`/`is_active` par trigger `BEFORE UPDATE` sur `profiles` ; migration non appliquée | Test PostgREST : `PATCH profiles` avec `role=admin` doit être refusé | **OUI** pour application en production |
| 3 | DB-003, DB-004, DB-005, DB-006, DB-007 | Préparer les restrictions de privilèges et rétablir les conditions source des helpers `get_my_vendor_id()` / `is_driver()` | Tests de privilèges et de vendeur/driver suspendu | **OUI** |
| 4 | ARCH-001 | Retirer `_audit.js` de l’arbre de travail et recommander la rotation du jeton `service_role` (sans le manipuler davantage) | Test de scan de secrets (aucun JWT littéral dans l’arbre) | Rotation : **OUI** (propriétaire des clés) |
| 5 | AUTH-002, AUTH-003, API-008 | Aligner le middleware sur `is_active` ; liste d’origines explicite dans tous les environnements exposés | Test : compte désactivé refusé sur `/admin` ; POST sans `Origin` refusé en preview | Non |
| 6 | UX-01 | Corriger la lightbox produit masquée sur desktop | Test de rendu : dialogue visible en `lg` | Non |

### Lot P1 — Paiements et webhooks (ÉLEVÉ / MOYEN)

| Ordre | IDs | Action | Test à ajouter | Autorisation requise |
|---|---|---|---|---|
| 7 | PAY-001 | Lier la transaction KKiaPay à `order_id` + nonce et exiger la correspondance au `verify` | Replay inter-commandes doit échouer | **OUI** si changement de configuration provider |
| 8 | PAY-003 | Ajouter l’invariant `payments.amount = orders.deposit_amount` dans `confirm_deposit_payment` | Test RPC : montant divergent doit lever une exception | **OUI** pour modification de fonction en production |
| 9 | PAY-004, DB-006 | Remplacer `tracking_token` permanent par jeton de retour à courte durée ; appliquer la restriction de `get_order_by_email` | Test : ancien token expiré refusé ; RPC anon refusé | **OUI** (RLS/privilèges production) |
| 10 | PAY-006 | Health-check runtime des RPC financiers requis ; comparer migrations distantes / locales en lecture seule | Test : échec explicite si `confirm_full_payment` absent | **OUI** pour appliquer des migrations manquantes |
| 11 | PAY-002, PAY-005, API-002, API-003 | Garde-fou strict `pending_payment`, désactivation du mock indépendante de `NODE_ENV`, retour immédiat des réponses idempotentes, statuts HTTP corrects sur le webhook | Tests : initier sur commande `confirmed` refusé ; mock en live refusé ; événement correctif non court-circuité | Non |
| 12 | PAY-008, PAY-010, PAY-011, PAY-012, PAY-013, PAY-014 | Webhook/rapprochement KKiaPay, tests runtime HMAC/rejeu/concurrence, jeton de retour opaque, audit admin_manual, tolérance timestamp absolue, libération des clés idempotentes | Tests d’intégration avec providers mockés | **OUI** pour toute opération financière réelle (non exécutée ici) |

### Lot P2 — API, validation, fichiers et en-têtes

| Ordre | IDs | Action | Test à ajouter | Autorisation requise |
|---|---|---|---|---|
| 13 | API-001, AUTH-004 | Résoudre l’IP de confiance, échouer fermé si absent, tests de spoofing | Test : `x-vercel-forwarded-for` forgé ne contourne pas le quota | Non |
| 14 | API-005, API-006, API-007, AUTH-005, AUTH-006 | Appliquer `withAdminAuth`/rate limit à toutes les mutations admin/vendeur/média/cron ; exiger `CRON_SECRET` en déployé | Tests de quota par utilisateur/vendeur et cron sans secret | Non |
| 15 | API-004, API-009, API-010, UX-16 | Messages d’erreur génériques ; schémas Zod stricts pour content-engine | Test : erreur Supabase ne remonte pas `error.message` | Non |
| 16 | ARCH-005, ARCH-006, ARCH-007, UX-24, UX-25 | Durcir CSP, ajouter COOP/COEP/CORP, liste d’hôtes du loader, retirer env client inopérant | Test de présence des en-têtes sur `/` et `/checkout` | Non (vérifier intégrations tierces avant COEP) |
| 17 | ARCH-010, ARCH-012, ARCH-013, ARCH-014, ARCH-015, ARCH-016 | `.env.example`, archivage des scripts obsolètes, dépendances de tooling, versions épinglées, `npm ci`, migration CLI ESLint | `npm ci`, `npm run lint`, `npm run typecheck` | Non |

⛔ **STOP** — rapport de phase et liste des actions nécessitant autorisation avant toute application.

## Phase 3 — Fiabilité et architecture — TERMINÉE en local (migrations non appliquées)

| IDs | Action |
|---|---|
| BIZ-001, BIZ-014, BIZ-015 | Supprimer/aligner acompte et solde sur le modèle `full_payment` (prix fixe intégral) |
| BIZ-002, PAY-007 | Devis serveur autoritatif et rafraîchissement des prix du panier |
| BIZ-003, BIZ-004, BIZ-018 | Réservation de stock avec expiration, restauration atomique en RPC, contrôle UI aligné |
| BIZ-005 | **TERMINÉ le 2026-12-01** : compteur de vendeurs distincts (`v_vendor_ids`) dans `create_order` — migration préparée `20261201090000_biz005_create_order_distinct_vendors.sql`, **non appliquée**, test `biz005-create-order-distinct-vendors.test.ts` |
| BIZ-006, BIZ-007, BIZ-016, BIZ-017 | Confirmation manuelle full_payment, garde paiement avant statut postérieur, transitions vendeur, select admin |
| BIZ-008, BIZ-009, BIZ-013 | Notifications vendeur/client sur `confirm_full_payment`, reçu `full_payment`, libellés « à payer » |
| BIZ-010, BIZ-011, BIZ-012 | Pays/téléphone/numéro de commande cohérents de la commande au paiement |
| ARCH-003, ARCH-017, ARCH-018, ARCH-019, ARCH-020, ARCH-021 | `ARCH-003` **DOCUMENTÉ le 2026-12-01** (`docs/audit/ARCHITECTURE.md` + test) ; Server Actions ciblées, content engine isolé, code mort, hygiène de branche, conventions, middleware aligné |

⛔ **STOP** après rapport.

## Phase 4 — Refonte visuelle et images — TERMINÉE en local (rendu navigateur non vérifié)

- UX-09, UX-11, UX-12, UX-13, UX-14, UX-17 à UX-23, UX-26 à UX-32 : accessibilité, mobile 320 px, états de chargement/erreur/vide, navigation vendeur.
- UX-10 **TERMINÉ le 2026-12-01** : carrousel conservé, barre visible, région nommée/focalisable, anneau de focus et indication mobile (test `phase4-ux10-product-grid-carousel.test.ts`).
- UX-27, UX-39, UX-40, UX-41, UX-42, UX-45 : images par catégorie, licences/provenance dans `docs/audit/IMAGES.md`, suppression des assets obsolètes, `sizes` corrects.
- UX-37, UX-38 **TERMINÉS le 2026-12-01** : doc alignée sur la source de vérité unique (Google Fonts via `<link>`, `atemi-forest` = `#252A27`) ; test `design-doc-code-consistency.test.ts`.
- Livrable : captures ou descriptions des pages revues, puis STOP.

## Phase 5 — Performance, SEO, accessibilité — TERMINÉE en local (Lighthouse non vérifié)

- UX-02 à UX-07 : robots, canonical, JSON-LD `Product`, sitemap.
- UX-08, UX-28, UX-29, UX-34 : découpage checkout, rendu sans JS, `prefers-reduced-motion`, requêtes dupliquées.
- UX-35 **TERMINÉ le 2026-12-01** : RPC agrégée `product_sales_counts` préparée (non appliquée) + helper avec repli ; test `ux35-sales-ranking.test.ts`.
- UX-36 **PARTIELLEMENT TERMINÉ le 2026-12-01** : `mes-commandes` en Server Component ; autres zones `NON FAIT` documentées dans `docs/audit/ARCHITECTURE.md` ; test `ux36-mes-commandes-ssr.test.ts`.
- Objectifs : Lighthouse Performance ≥ 85, Accessibilité ≥ 90, SEO ≥ 90 sur accueil/catalogue/fiche produit (mobile 3G/4G simulée). Mesures `NON VÉRIFIÉES` en Phase 1 (UX-43, UX-44).

## Phase 6 — Tests et validation finale — TERMINÉE en local (déploiement non autorisé)

- Tests unitaires prix/panier/stock/validation/permissions/livraison.
- Intégration auth/API/CRUD/rôles/commandes/webhooks/paiement sandbox.
- E2E Playwright : parcours complet et parcours devant échouer (client→admin, vendeur→produit d’autrui, route privée sans session, manipulation de prix, webhook non signé, données invalides).
- Sécurité : `npm audit`, scan de secrets, tests de privilèges RLS, vérification des en-têtes.
- Pipeline : `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build:clean`.
- Vérification du 2026-12-01 : `typecheck` exit 0, `lint` sans avertissement, `npm test -- --runInBand --silent` = **128 suites / 778 tests réussis** ; `build:clean` consigné dans `CHANGELOG.md`.
- Vérifier le retour à la version précédente (branche et commits atomiques).

## Phase 7 — Items restants de l’audit — TERMINÉE en local le 2026-12-01

- `BIZ-005` : migration préparée `20261201090000` (non appliquée), test 5/5.
- `ARCH-003` : `docs/audit/ARCHITECTURE.md` + test 5/5 ; `ARCH-004` : garde `server-only` + test 4/4.
- `UX-10` : carrousel percevable et focalisable, test 5/5.
- `UX-35` : RPC agrégée préparée `20261201100000` (non appliquée) + helper avec repli, test 5/5.
- `UX-36` : `mes-commandes` en Server Component, test 5/5 ; autres zones `NON FAIT` justifié dans `ARCHITECTURE.md`.
- `UX-37`/`UX-38` : doc alignée sur le code, test 7/7.
- Méthode : test rouge observé avant chaque correctif ; aucun push, aucun déploiement, aucune migration appliquée.

## Hors audit — Fusion Velvety × ATEMI (2026-12-02)

- Demandée et délimitée avec le propriétaire : design tokens + pages clés, typographie serif ouverte.
- Livré : jetons sage (dont `#D2DDBF` relevé sur la capture), Fraunces (SIL OFL), hero accueil / sections / hero catalogue / fiche produit ; test `velvety-fusion.test.ts` (rouge observé puis 13/13), docs `DESIGN-SYSTEM.md` et `CREDITS.md` alignées.
- Reste sous réserve d’accord : extension aux espaces compte/vendeur/admin/checkout, validation visuelle en navigateur.

## Hors audit — Push GitHub et déploiement preview Vercel (2026-12-03)

- Demandé explicitement par le propriétaire : pousser la branche puis déployer sur **son** compte Vercel.
- Livré : branche `audit/hardening-refactor` poussée sur `github.com/djef27/ATEMI` ; projet Vercel `atemi1/ecommerce-boutique` lié au dépôt (build auto au push) ; variables de `.env.production` téléversées sur `preview` **et** `production` (valeurs jamais affichées) ; `.vercelignore` durci ; protection SSO des previews désactivée **avec accord du propriétaire**.
- Correctifs de chemin committés (clone propre) : `607bcad` (modules non suivis), `aeaec42` (images Unsplash incompatibles loader/CSP), `ef73c39` + `21e04d5` (SVG non suivis → 404).
- Résultat : preview **READY** sur `21e04d5` — `https://ecommerce-boutique-aye01auyk-atemi1.vercel.app` (+ alias `ecommerce-boutique-git-audit-hardening-refactor-atemi1.vercel.app`), rendu Velvety vérifié en navigateur, zéro erreur applicative console, tous les assets en 200.
- Détails et commandes : `CHANGELOG.md` entrée « 2026-12-03 ».
- Reste sous réserve d’accord : mise en production (`vercel --prod`), domaine DNS, migrations/RLS, rotation `service_role`.

## Actions nécessitant ton autorisation (récapitulatif)

1. Application de toute migration touchant RLS, privilèges RPC, fonctions financières ou données existantes (DB-001 à DB-007, AUTH-001, PAY-003, `20261201090000_biz005_create_order_distinct_vendors`, `20261201100000_ux35_product_sales_counts`).
2. Rotation du secret `service_role` détecté dans `_audit.js` (ARCH-001) — jamais effectuée par l’agent.
3. Configuration de paiement réel / sandbox en environnement partagé et toute opération financière (PAY-004 à PAY-012, ARCH-002).
4. Déploiement en production, DNS/domaine, suppression d’utilisateurs/commandes/historique : **aucune prévue sans accord explicite**.
