# Audit final de bout en bout — Atémi (site e-commerce Next.js/Supabase)

**Périmètre** : audit statique (lecture de code uniquement). Aucun SQL exécuté, aucune connexion à une base, aucun secret affiché, aucun déploiement. Aucun test/build/recette navigateur n'a été exécuté dans le cadre de cet audit.

**Sources principales** : `docs/audit/REVOKE_ORDER_ANALYSIS.md` (Mission 1), `docs/audit/SITE_LINKS_ACCESS_AUDIT.md` (liens + accès), `docs/audit/PUBLIC_ROUTES_AUDIT.md` (routes publiques), `docs/production/RPC_HARDENING_RUNBOOK.md`, inventaire production (workflows, env, docs).

---

## 1. État global

Le projet est une boutique Next.js (App Router) + Supabase (Postgres). Conformément aux précédents audits :

- **Aucun lien interne cassé** : tous les chemins de base (pages, routes dynamiques, statiques) ont une cible valide ; les deux « endpoints » suspects `/api/vendor/orders` et `/api/admin/orders` sont des bases résolues par `OrderStatusSelect` (`fetch(\`${endpoint}/${orderId}\`)`, src/components/order-status-select.tsx:35) vers les routes dynamiques `/api/vendor/orders/[id]` et `/api/admin/orders/[id]`.
- **Contrôles d'accès en place** : pages `/admin*…` (admin), `/vendor*…` (vendor), `/mon-compte`, `/mes-commandes`, `/mes-commandes/[id]` (login) via `src/middleware.ts` + `src/lib/supabase/middleware.ts`; routes `/api/admin/*`, `/api/content-engine/*`, `/api/payment/confirm` (admin), `/api/vendor/*`, `/api/media*` (vendor), cron (`/api/cron/cleanup-trash`, `/api/notifications/dispatch` via bearer `CRON_SECRET`), service key (`/api/payment/webhook`, `/api/payment/saspay/webhook`, `/api/payment/kkiapay/verify`, `/api/payment/mock/confirm`).
- **Webhooks** exclus du middleware de session : `/api/whatsapp/webhook` (signature Meta), `/api/payment/webhook` (secret service).

## 2. État des migrations (privileges / fonctions)

Conclusons de `docs/audit/REVOKE_ORDER_ANALYSIS.md` : aucun `CREATE OR REPLACE` ultérieur ne remet de droits ; pas de `DROP FUNCTION` après phase3 ; pas de `ALTER DEFAULT PRIVILEGES` dans `supabase/migrations`.

Migrations marquées **NON APPLIQUÉE** (à appliquer avec autorisation écrite du propriétaire) :
- `20261011120000_restrict_order_email_recovery.sql` (restreint `get_order_by_email` : EXECUTE réservé à service_role)
- `20261130120000_phase2_rls_role_hardening.sql`
- `20261130131000_phase2_payment_invariants.sql` (ligne 4 : « NOUVELLE et NON APPLIQUÉE »)
- `20261130140000_phase3_business_invariants.sql`
- `20261201100000_ux35_product_sales_counts.sql`
- `20261201090000_biz005_create_order_distinct_vendors.sql`
- `20261212120000_cosmetic_catalog.sql`

Migrations durcissement RPC créées mais **non appliquées** : `supabase/migrations/20261215120000_harden_rpc_privileges.sql` (runbook : `docs/production/RPC_HARDENING_RUNBOOK.md`).

## 3. Points ouverts fonctionnels / SQL

1. **`claim_pending_whatsapp_notifications` — bug P0 (PostgreSQL 42803).** Définition unique : `supabase/migrations/20260911130000_notification_dispatcher.sql:50`, avec `returning jsonb_agg(...) into v_rows;` dans le `UPDATE` (L86-93). Copie identique dans `supabase/schema_prod_snapshot.sql:240` (~L272-279) et dans la copie sandbox. Aucune version corrigée trouvée (aucune occurrence dans `remote_schema_backup.sql`). **Version corrigée écrite (non appliquée)** : `supabase/migrations/20261216120000_fix_claim_pending_whatsapp_notifications.sql` (agrégat déplacé hors du `RETURNING`, CTE `claimed` ; même sémantique de claim `FOR UPDATE SKIP LOCKED`). Conséquence : le mécanisme de claim atomique des notifications WhatsApp est inutilisable en l'état (avant application de la correction).
2. **`get_order_by_email`** : privilèges à durcir ; la migration de restriction (`20261011120000_restrict_order_email_recovery.sql`) est en attente d'application.
3. **`search_path`** : le signalement d'un `search_path` « mal écrit » n'a pas pu être reproduit à partir de la lecture statique — les définitions inspectées portent toutes `SET search_path = 'public, pg_temp'` : `supabase/migrations/20261119120000_round_deposits_to_xof_units.sql:18`, `supabase/migrations/20261124120000_full_payment_supplier_operations.sql:76` (create_order_with_integer_xof_amounts) et `:176` (confirm_full_payment), `supabase/migrations/20261130140000_phase3_business_invariants.sql:114` (confirm_full_payment), `supabase/schema_prod_snapshot.sql:642`. Aucune preuve de défaut n'a pu être établie ; à confirmer par relecture des corps (références non qualifiées) si le signalement persiste.
4. **Route mock de paiement** : bloquée en production — `src/app/api/payment/mock/confirm/route.ts:16-18` répond 404 « Route indisponible » dès que `isLivePaymentEnvironment()` est vrai (`NODE_ENV=production` ou `VERCEL_ENV=production`, src/lib/payment/config.ts:39-42) ; seconde garde `!getPaymentConfig().isMock` → 409 (L21-26).

## 4. Inventaire ops

- `vercel.json` : framework nextjs ; un seul cron : `/api/notifications/dispatch`, `0 0 * * *`.
- `.github/workflows/ci.yml` : push/PR ; jobs Lint, Typecheck, Test, Build (+ `npm audit`) avec placeholders d'env (Supabase URL placeholder, `PAYMENT_PROVIDER: mock`).
- `.github/workflows/lighthouse-ci.yml` : `workflow_dispatch` (input `preview_url`), audits home (perf preset, 3 runs) et catalogue, desktop preset ; certaines étapes `continue-on-error`.
- Fichiers d'env locaux : `.env.example`, `.env.local`, `.env.production`, `.env.sandbox`, `.env.sandbox.example`, `.env.sandbox.local`, `.env.sasspay`, `.vercel.bak/.env.preview.local`.
- `docs/production/` : `ENV_CHECKLIST.md`, `GO_LIVE_RUNBOOK.md`, `LEGAL_AND_CONTENT_CHECKLIST.md`, `MONITORING_AND_ROLLBACK.md`, `PAYMENT_ACTIVATION_CHECKLIST.md`, `RPC_HARDENING_RUNBOOK.md`.
- Tests : Jest (`jest.config.js`, ts-jest, jsdom ; nombreux `*.test.ts(x)` sous `src`). Playwright : **absent** (pas de `playwright.config.*`, pas de `e2e/`).

## 5. Ce qui reste à faire (priorisé)

1. **Corriger `claim_pending_whatsapp_notifications`** (bug 42803 : agrégat dans RETURNING) par une migration dédiée (CTE/dé-agrégation) ; testée sur sandbox. (docs/audit/PUBLIC_ROUTES_AUDIT.md §1 ne traite pas ce point ; voir §3.1)
2. **Appliquer les migrations NON APPLIQUÉE** (liste §2) avec autorisation écrite : `20261011120000…` (get_order_by_email), phase2, phase2 payment invariants, phase3, ux35, biz005, cosmetic_catalog.
3. **Corriger le `search_path`** sur `confirm_full_payment` et `create_order_with_integer_xof_amounts` (review du corps + `SET search_path`) — point ouvert du runbook.
4. **Appliquer le durcissement RPC** : `supabase/migrations/20261215120000_harden_rpc_privileges.sql` via `docs/production/RPC_HARDENING_RUNBOOK.md` (sandbox d'abord, jamais production sans autorisation écrite).
5. **Vérifications runtime** (non exécutées dans cet audit, à faire par l'opérateur) : `npm run typecheck`, `npm test`, `npm run build`, recette navigateur (Chromium/WebKit : accueil, catalogue, fiche, panier, checkout, paiement mock, compte/admin/vendeur, 0 erreur console, CLS/LCP/INP), revue RLS, backup, DNS, déploiement, vérifications, retour arrière (procédures `docs/production/*`).

## 6. Constats annexes confirmés

- Liens : aucun lien cassé (voir `docs/audit/SITE_LINKS_ACCESS_AUDIT.md` §1 pour le détail).
- Routes publiques : audit détaillé dans `docs/audit/PUBLIC_ROUTES_AUDIT.md`.
- Les deux faux positifs `/api/vendor/orders` et `/api/admin/orders` sont résolus par `OrderStatusSelect` (`${endpoint}/${orderId}`).
- `/confirmation`, `/mobile-preview`, `/reset-password` : aucune entrée de lien interne (occurrence uniquement dans robots.ts ou redirection).
- `/driver` : préfixe protégé par le middleware, aucune page/route.

**Tout reste dépend d'une autorisation écrite pour les migrations/SQL** (aucune exécution n'a été faite par cet agent).
