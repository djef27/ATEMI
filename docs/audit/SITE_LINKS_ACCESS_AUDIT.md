# Audit liens & contrôles d'accès — Atémi (lecture seule)

**Statut :** audit statique (lecture de code uniquement). Aucun SQL exécuté, aucune connexion à une base, aucun secret affiché.

**Périmètre :** pages, layouts et route handlers du framework Next.js App Router (`src/app/**`), composants (`src/components/**`), helpers de liens (`src/lib/**`, `src/hooks/**`, `src/contexts/**`). Les cibles ont été vérifiées contre les fichiers `src/app/**/page.tsx` et `src/app/**/route.ts`.

---

## 1. Liens internes — résultat

### 1.1 Chemins de base et statut

Tous les chemins de base ci-dessous ont une cible valide (page ou route), sauf mention contraire.

| Chemin de base | Statut | Sources principales (fichier:ligne) |
|---|---|---|
| `/` | OK (page `src/app/page.tsx`) | `src/components/breadcrumbs.tsx:38`, `src/components/header-inner.tsx:192,526`, `src/components/footer-inner.tsx:75`, `src/app/error.tsx:31`, `src/app/not-found.tsx:15` |
| `/products` (+ variants `?category=…`, `?sort=new`, `?sort=best`, `?q=…`, `?availability=in-stock`, `?new=1`) | OK (page `src/app/products/page.tsx`) | `src/components/header-inner.tsx:223,258,261`, `src/components/footer-inner.tsx:102`, `src/components/home/PromoBanner.tsx:21`, `src/components/home/HeroSection.tsx:41,48,103`, `src/components/home/CtaSection.tsx:17`, `src/app/cart/page.tsx:71,110,190`, `src/app/checkout/page.tsx:616`, `src/app/a-propos/page.tsx:34,115`, `src/app/comment-ca-marche/page.tsx:71`, `src/app/products/error.tsx:29` |
| `/products/{slug}` (dynamique) | OK (page `src/app/products/[slug]/page.tsx`) | `src/components/product-card.tsx:32`, `src/components/quick-view-modal.tsx:231`, `src/components/cart-item-row.tsx:16`, `src/components/cart-drawer.tsx:155,174`, `src/components/catalog-hero.tsx:49,65`, `src/components/home/HeroSection.tsx:87`, `src/components/home/ProductGrid.tsx:51`, `src/app/products/[slug]/page.tsx:362,620` |
| `/cart` | OK (page `src/app/cart/page.tsx`) | `src/app/checkout/page.tsx:814`, `src/components/cart-drawer.tsx:237` |
| `/checkout` | OK (page `src/app/checkout/page.tsx`) | `src/components/cart-drawer.tsx:245`, `src/app/cart/page.tsx:184` |
| `/login` | OK (page `src/app/(auth)/login/page.tsx`) | `src/components/header-inner.tsx:415,580`, `src/components/footer-inner.tsx:123`, `src/app/(auth)/register/page.tsx:213`, `src/app/(auth)/forgot-password/page.tsx:40,53`, `src/app/(auth)/reset-password/page.tsx:89`, `src/app/mon-compte/page.tsx:31`, `src/app/mes-commandes/[id]/page.tsx:37`, `src/app/mes-commandes/page.tsx:30` |
| `/register` | OK (page `src/app/(auth)/register/page.tsx`) | `src/components/header-inner.tsx:587`, `src/app/confirmation/page.tsx:143`, `src/app/(auth)/login/page.tsx:116` |
| `/forgot-password` | OK (page `src/app/(auth)/forgot-password/page.tsx`) | `src/app/(auth)/login/page.tsx:80` |
| `/reset-password` | OK (page `src/app/(auth)/reset-password/page.tsx`) mais **aucun lien interne racine** (seul un `redirectTo` dans `src/app/(auth)/forgot-password/page.tsx:22`) | — |
| `/mon-compte` | OK (page `src/app/mon-compte/page.tsx`) | `src/components/header-inner.tsx:352`, `src/components/footer-inner.tsx:120` |
| `/mes-commandes` | OK (page `src/app/mes-commandes/page.tsx`) | `src/components/header-inner.tsx:361`, `src/components/footer-inner.tsx:119`, `src/app/mon-compte/page.tsx:141`, `src/app/mes-commandes/[id]/page.tsx:87,102` |
| `/mes-commandes/{id}` (dynamique) | OK (page `src/app/mes-commandes/[id]/page.tsx`) | `src/app/mes-commandes/page.tsx:64` |
| `/recu` | OK (page `src/app/recu/page.tsx`) | `src/components/header-inner.tsx:370`, `src/app/mon-compte/page.tsx:152` |
| `/suivi` | OK (page `src/app/suivi/page.tsx`) | `src/app/mes-commandes/[id]/page.tsx:199`, `src/app/paiement/page.tsx:471,501`, `src/app/confirmation/page.tsx:111` |
| `/paiement` | OK (page `src/app/paiement/page.tsx`) | `src/app/confirmation/page.tsx:119`, `src/app/recu/page.tsx:70,78`, `src/app/paiement/page.tsx:98` |
| `/confirmation` | OK (page `src/app/confirmation/page.tsx`) mais **aucun lien interne** ne pointe vers `/confirmation` | — |
| `/a-propos` | OK (page `src/app/a-propos/page.tsx`) | `src/components/home/StorySection.tsx:53` |
| `/comment-ca-marche` | OK (page `src/app/comment-ca-marche/page.tsx`) | `src/components/header-inner.tsx:264,569`, `src/components/footer-inner.tsx:116`, `src/components/mobile-preview-client.tsx:230` |
| `/contact` | OK (page `src/app/contact/page.tsx`) | `src/lib/atemi-public-routes.ts:4`, `src/app/robots.ts:16` |
| `/cgv` | OK (page `src/app/cgv/page.tsx`) | `src/components/footer-inner.tsx:145` |
| `/politique-de-confidentialité` | OK (page `src/app/politique-de-confidentialité/page.tsx`) | `src/components/footer-inner.tsx:146` |
| `/devenir-vendeur` | OK (page `src/app/devenir-vendeur/page.tsx`) | `src/lib/atemi-public-routes.ts:6` |
| `/design-system` | OK (page `src/app/design-system/page.tsx`) | `src/lib/atemi-public-routes.ts:7` |
| `/mobile-preview` | OK (page `src/app/mobile-preview/page.tsx`) mais **aucun lien interne** (occurrence seulement dans `src/app/robots.ts:16`) | — |
| `/admin`, `/admin/commandes`, `/admin/paiements`, `/admin/vendeurs`, `/admin/produits`, `/admin/categories`, `/admin/livraison`, `/admin/content`, `/admin/content/products`, `/admin/content/queue`, `/admin/content/schedule`, `/admin/content/settings` | OK (pages sous `src/app/admin/**`) | `src/app/admin/layout.tsx:11-18`, `src/app/admin/page.tsx:89,152,170`, `src/app/admin/content/page.tsx:242,252,262`, `src/components/header-inner.tsx:390` |
| `/vendor`, `/vendor/produits`, `/vendor/commandes` | OK (pages sous `src/app/vendor/**`) | `src/app/vendor/layout.tsx:9-11`, `src/app/vendor/page.tsx:143,161` |
| `/driver` | **préfixe de protection** mais **aucune page ni route** n'existe ; aucun lien ne pointe vers `/driver` | `src/lib/supabase/middleware.ts:111` |

Liens dynamiques et leurs bases :

- `/products?category={slug}` (catégories Supabase) → base `/products` : `src/components/header-inner.tsx:233,545`, `src/components/footer-inner.tsx:105`, `src/components/home/CategoryCard.tsx:15`, `src/app/products/[slug]/page.tsx:363`, `src/app/products/page.tsx:644,753`.
- `/products?sort=new` / `?sort=best` / `?q=…` / `?new=1` / `?availability=in-stock` → base `/products` : `src/components/header-inner.tsx:258,261,555,562`, `src/components/home/HeroSection.tsx:48`, `src/components/search-bar.tsx:20`, `src/components/mobile-filter-bar.tsx:37`, `src/components/sort-select.tsx:21`, `src/app/products/page.tsx:532,553,661,674,695`.
- `/suivi?order={…}&token={…}` : `src/app/mes-commandes/[id]/page.tsx:199`, `src/app/paiement/page.tsx:471,501`, `src/app/confirmation/page.tsx:111`.
- `/paiement?order={…}&token={…}` : `src/app/confirmation/page.tsx:119`, `src/app/recu/page.tsx:70,78`.
- `/recu?order={…}&token={…}` : `src/app/paiement/page.tsx:465`.

### 1.2 Correction — « endpoints » `/api/vendor/orders` et `/api/admin/orders`

Un audit intermédiaire a signalé ces deux chemins comme inexistants. **Vérification** : ce sont des chemins de base passés en prop `endpoint` à `OrderStatusSelect`, qui fait `fetch(\`${endpoint}/${orderId}\`)` (source : `src/components/order-status-select.tsx:35`). Les routes dynamiques existent donc :

- `/api/vendor/orders/{id}` → `src/app/api/vendor/orders/[id]/route.ts` (PATCH, vendor + ownership).
- `/api/admin/orders/{id}` → `src/app/api/admin/orders/[id]/route.ts` (GET, PATCH, admin).

Références du prop : `src/app/vendor/commandes/page.tsx:154` (`endpoint="/api/vendor/orders"`) et `src/app/admin/commandes/page.tsx:147` (`endpoint="/api/admin/orders"`).

### 1.3 Liens statiques et ancrages

- `/icon.svg`, `/fonts/inter-var.woff2`, `/fonts/fraunces-var.woff2` : `src/app/layout.tsx:60-62`.
- Images : `src/app/products/[slug]/page.tsx:324`, `src/components/cart-item-row.tsx:17`, `src/components/cart-drawer.tsx:151` (`/images/placeholders/product.svg`) ; `src/lib/category-imagery.ts:1,29,30` (catégories) ; `src/app/cart/page.tsx:51`, `src/app/checkout/page.tsx:805` (editorial).
- Ancre `#main-content` : `src/app/layout.tsx:71`.
- Ancre `#products` : `id="products"` présent sur la page produits — `src/app/products/page.tsx:589` (le lien `href="#products"` de `src/components/catalog-hero.tsx:39` ne résout que sur la page `/products`).

### 1.4 Liens externes

Valeurs provenant de `src/lib/site-config.ts:25-33` (`whatsappUrl = https://wa.me/...`), variables `NEXT_PUBLIC_INSTAGRAM_URL` / `NEXT_PUBLIC_FACEBOOK_URL` (`src/lib/site-config.ts:68-74`) et autres URL de providers (kkiapay CDN, saspay/fedapay APIs, Brevo, facebook graph, tiktok, publishing engine). **Non vérifiables sans accès réseau** — aucune URL n'est confirmée fonctionnelle depuis le dépôt.

---

## 2. Matrice d'accès — pages

Sources : `src/middleware.ts:22-33` (matcher), `src/lib/supabase/middleware.ts:36` (`updateSession`), `src/lib/supabase/middleware.ts:26-34` (`isProfileAllowedForArea`).

| Page(s) | Accès | Preuve |
|---|---|---|
| `/`, `/products`, `/products/[slug]`, `/a-propos`, `/cart`, `/checkout`, `/comment-ca-marche`, `/confirmation`, `/contact`, `/cgv`, `/politique-de-confidentialité`, `/devenir-vendeur`, `/design-system`, `/mobile-preview`, `/recu`, `/suivi`, `(auth)/login`, `(auth)/register`, `(auth)/forgot-password`, `(auth)/reset-password` | public | aucune garde lisible dans le fichier (middleware ne matche pas ces préfixes) |
| `/mon-compte`, `/mes-commandes`, `/mes-commandes/[id]` | login requis (sinon redirect `/login?redirect=…`) | `src/lib/supabase/middleware.ts:131-141` ; `src/app/mon-compte/page.tsx:31`, `src/app/mes-commandes/page.tsx:27-31`, `src/app/mes-commandes/[id]/page.tsx:37` |
| `/admin`, `/admin/commandes`, `/admin/paiements`, `/admin/vendeurs`, `/admin/produits`, `/admin/categories`, `/admin/livraison`, `/admin/content*`, `/admin/content/settings`, `/admin/content/schedule`, `/admin/content/queue` (12 pages) | admin (login + `is_active` + role admin) | `src/lib/supabase/middleware.ts:71-89` + `src/lib/supabase/middleware.ts:26-34` |
| `/vendor`, `/vendor/produits`, `/vendor/commandes` | vendor (login + rôle vendor ou admin + `is_active`) | `src/lib/supabase/middleware.ts:91-109` + `src/lib/supabase/middleware.ts:26-34` ; garde locale `if (!user) return;` : `src/app/vendor/page.tsx:40`, `src/app/vendor/produits/page.tsx:167`, `src/app/vendor/commandes/page.tsx:88` |

Notes :
- Aucun middleware par dossier (`src/app/admin/middleware.ts`, `src/app/vendor/middleware.ts` n'existent).
- Le header n'affiche `/vendor` et `/admin` que si `profile.role` le permet (`src/components/header-inner.tsx:378-396`).
- Le footer n'affiche `/mes-commandes` et `/mon-compte` que si `user` existe (`src/components/footer-inner.tsx:117-124`).

---

## 3. Matrice d'accès — API routes

Sources : lecture de chaque `src/app/api/**/route.ts`. Règles globales : `src/middleware.ts:4-7` exclut du `updateSession` `/api/whatsapp/webhook` et `/api/payment/webhook`.

### 3.1 Routes publiques (aucune auth côté code)

| Endpoint | Méthodes | Preuves |
|---|---|---|
| `/api/whatsapp/webhook` | GET, POST | authentification par signature `X-Hub-Signature-256` ; exclue du middleware (`src/middleware.ts:4-17`) |
| `/api/payment/saspay/verify` | POST | aucune garde lisible |
| `/api/payment/methods` | GET | `withRateLimit` seulement (`src/app/api/payment/methods/route.ts:6`) |
| `/api/payment/initiate` | POST | doc « Client/guest-facing endpoint » ; aucune garde (`src/app/api/payment/initiate/route.ts:28-32`) |
| `/api/cart/quote` | POST, GET | zod + admin client, pas de session check |
| `/api/contact` | POST | rate limit + insert `contact_messages` (`src/app/api/contact/route.ts:13`) |
| `/api/newsletter` | POST | aucune garde lisible |
| `/api/geography/countries`, `/api/geography/regions`, `/api/geography/cities` | GET | données statiques |
| `/api/delivery-zones` | GET | rate limit + admin client, pas de session |
| `/api/products/stock` | POST | `createServerSupabaseClient` mais aucun `getUser`/auth helper |
| `/api/order/recovery` | POST | doc « guest order recovery » ; aucune garde |
| `/api/orders` | POST | session optionnelle (« guest checkout ») — `getUser()` lu, pas de refus si absent |

### 3.2 Routes nécessitant la service key (`validateServiceRoleKey`)

| Endpoint | Preuves |
|---|---|
| `/api/payment/webhook` | `src/app/api/payment/webhook/route.ts:101` |
| `/api/payment/saspay/webhook` | `src/app/api/payment/saspay/webhook/route.ts:24` |
| `/api/payment/kkiapay/verify` | `src/app/api/payment/kkiapay/verify/route.ts:34` |
| `/api/payment/mock/confirm` | `src/app/api/payment/mock/confirm/route.ts:27` |

### 3.3 Routes cron (bearer `CRON_SECRET`)

| Endpoint | Preuves |
|---|---|
| `/api/cron/cleanup-trash` | `isCronBearerValid` : `src/app/api/cron/cleanup-trash/route.ts:35-44` |
| `/api/notifications/dispatch` | `isCronBearer` : `src/app/api/notifications/dispatch/route.ts:10` ; sinon admin (`requireAdminAuth` L133) |

Cron Vercel déclaré dans `vercel.json:3-7` : un seul, `/api/notifications/dispatch`, `0 0 * * *`.

### 3.4 Routes admin

- Tous `/api/admin/*` : `withAdminAuth` (imports/exports : `src/app/api/admin/categories/route.ts:2,6,31`, `.../categories/[id]/route.ts:3,17,85`, `.../delivery-zones/route.ts:2,13,72`, `.../delivery-zones/[id]/route.ts:2,10,113`, `.../env-status/route.ts:2,15`, `.../notifications/route.ts:3,10`, `.../orders/[id]/route.ts:3,44,88`, `.../produits/route.ts:2,6,35`, `.../produits/[id]/route.ts:4,10,37,147`, `.../vendeurs/route.ts:2,6,31`, `.../vendeurs/[id]/route.ts:2,38,85,139`).
- `/api/content-engine/*` : `withContentAdminAuth` (`src/lib/ai-engine/config/feature-flag.ts:21`).
- `/api/payment/confirm` : admin (contrôle `profile.role !== 'admin' || !is_active` à `src/app/api/payment/confirm/route.ts:124`).

### 3.5 Routes vendor

- `/api/vendor/produits`, `/api/vendor/produits/[id]`, `/api/vendor/produits/[id]/variantes`, `/api/vendor/produits/[id]/restore`, `/api/vendor/orders/[id]` : `requireVendorAuth` (+ `isAllowedOrigin`, parfois ownership) ; ex. `src/app/api/vendor/produits/route.ts:4,9,16`.
- `/api/media`, `/api/media/[id]` : `requireVendorAuth` (+ ownership) ; ex. `src/app/api/media/route.ts:2,24,61`.

---

## 4. Constats et points restants (état production)

1. **`claim_pending_whatsapp_notifications` — bug fonctionnel (P0).** La définition (unique, dans `supabase/migrations/20260911130000_notification_dispatcher.sql:50`) contient `returning jsonb_agg(...) into v_rows;` dans un `UPDATE` (L86-93) → erreur PostgreSQL **42803** (« aggregate functions are not allowed in RETURNING »). La fonction est inutilisable en l'état ; aucune version corrigée n'a été trouvée (`supabase/schema_prod_snapshot.sql:240`, copie sandbox identique ; `remote_schema_backup.sql` : aucune occurrence).
2. **`get_order_by_email`** — privilèges à durcir : migrations prêtes mais non appliquées (`20261011120000_restrict_order_email_recovery.sql` : `REVOKE ALL … FROM PUBLIC, anon, authenticated` + `GRANT EXECUTE … TO service_role`, avec garde fail-loud ; bloc équivalent dans `20261130120000_phase2_rls_role_hardening.sql`).
3. **`search_path`** — point ouvert signalé (`docs/production/RPC_HARDENING_RUNBOOK.md` §6) sur `confirm_full_payment` et `create_order_with_integer_xof_amounts` ; aucune migration de correction dédiée n'a été trouvée (plusieurs définitions contiennent des instructions `SET search_path`, ex. `20261130140000_phase3_business_invariants.sql:47,114`).
4. **Durcissement RPC** — `supabase/migrations/20261215120000_harden_rpc_privileges.sql` existe (REVOKE des rôles clients + GRANT EXECUTE TO service_role pour `confirm_full_payment`, `confirm_deposit_payment`, `restore_order_stock`, `release_expired_order_reservations`) mais n'est **pas appliquée** ; le runbook `docs/production/RPC_HARDENING_RUNBOOK.md` décrit le processus (sandbox d'abord, jamais production sans autorisation écrite).
5. **Migrations marquées NON APPLIQUÉE** (à traiter avec autorisation écrite) : `20261011120000_restrict_order_email_recovery.sql`, `20261130120000_phase2_rls_role_hardening.sql`, `20261130140000_phase3_business_invariants.sql`, `20261201100000_ux35_product_sales_counts.sql`, `20261201090000_biz005_create_order_distinct_vendors.sql`, `20261212120000_cosmetic_catalog.sql`.
6. **Environnement** : fichiers présents `.env.example`, `.env.local`, `.env.production`, `.env.sandbox`, `.env.sandbox.example`, `.env.sandbox.local`, `.env.sasspay`, `.vercel.bak/.env.preview.local` (aucun secret affiché).

---

## 5. Conclusion

- **Tous les liens internes** (pages, routes dynamiques, statiques, bases de query) ont une cible existante ; les deux « endpoints » suspects `/api/vendor/orders` et `/api/admin/orders` sont en réalité des bases résolues par `OrderStatusSelect` (`${endpoint}/${orderId}`).
- **Contrôles d'accès** en place : pages admin/vendor/mon-compte/mes-commandes protégées par le middleware (login + profil actif + rôle), routes admin/vendor/cron derrière les gardeurs correspondants ; les webhooks (`/api/whatsapp/webhook`, `/api/payment/webhook`) sont exclus du middleware et authentifiés par signature/secret.
- **Ce qui reste à faire pour la production** : corriger `claim_pending_whatsapp_notifications` (bug 42803), appliquer les migrations prêtes mais non appliquées (`get_order_by_email`, phase2, phase3, ux35, biz005, cosmetic_catalog), corriger le `search_path` (point ouvert), appliquer le durcissement RPC (`20261215120000_harden_rpc_privileges.sql`) via `docs/production/RPC_HARDENING_RUNBOOK.md`.
