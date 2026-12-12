# Phase 1 — Audit technique avant refonte beauté

**Date :** 2026-12-12  
**Branche :** `redesign/beauty-store`  
**Point de restauration local :** tag `checkpoint-before-beauty-redesign-2026-12-12`  
**Base Git :** tête contenant les commits locaux `2c08cac` (checkpoint paiement) et `c3db7fc` / `e468a32` (première passe cosmétique + contraste footer).  
**Important :** cette passe cosmétique précédente contredit le nouveau brief sur deux points : branding géographique/culturel et direction « Modern African Beauty Luxury ». Elle est donc **audité comme état intermédiaire non conforme**, à remplacer en Phase 6. Aucun code fonctionnel n’a été modifié pendant cette phase d’audit.

## Avertissement Git

`git status` au démarrage de la phase :

- Branche initiale : `refonte-cosmetique-premium`.
- Aucune modification suivie non commitée relevée après checkpoint.
- Fichiers/dossiers non suivis préexistants, **non touchés** :
  - `.agents/skills/hallmark/`, `.agents/skills/supabase/`
  - `.hallmark/`, `.hermes/skills/hallmark/`, `.hermes/skills/supabase/`
  - `.mcp.json`, `.playwright-mcp/`, `.vscode/mcp.json`
  - `install-windows.ps1`
  - `scripts/dev-sandbox.mjs`, `scripts/supabase-sandbox.mjs`
  - `src/app/api/payment/kkiapay/verify/__tests__/`
  - `src/lib/__tests__/supabase/`
  - `src/lib/supabase/environment.ts`
  - `supabase/migrations/20261206100000_saspay_checkout_sessions.sql`
  - `supabase/sandbox-project/`

La branche `redesign/beauty-store` a été créée depuis la tête courante. Les fichiers non suivis restent en place.

---

## 1. Versions réelles confirmées

Source : `package.json` et modules installés via build précédent.

| Élément | Réalité constatée |
|---|---|
| Next.js | `15.5.29` exécuté ; dépendance `^15.5.27` — **pas 14.x** |
| React / React DOM | `18.3.0` |
| TypeScript | `5.5.0` |
| Supabase JS | `@supabase/supabase-js ^2.45.0`, `@supabase/ssr ^0.5.0` |
| CSS | Tailwind CSS 3.4, PostCSS, Autoprefixer |
| État panier | Zustand |
| Validation | Zod 4.6.7 |
| Icônes | Lucide React |
| Tests | Jest 29, ts-jest, Testing Library |
| Paiement SDK/format | `@kkiapay-org/nodejs-sdk`, `fedapay`, adaptateur SasPay maison |
| E-mail | Brevo via `src/lib/email.ts`, variable `BREVO_API_KEY` |
| Géographie | `country-state-city`, `world-countries` |

Scripts :

- `dev`, `dev:turbo`, `dev:clean`
- `build`, `build:clean`
- `start`
- `lint` = `eslint src`
- `typecheck` = `tsc --project tsconfig.typecheck.json --noEmit`
- `test`, `test:watch`, `test:coverage` = Jest

## 2. Routes publiques

Pages relevées sous `src/app` :

- Accueil `/`
- Catalogue `/products`
- Fiche produit `/products/[slug]`
- Panier `/cart`
- Checkout `/checkout`
- Paiement `/paiement`
- Confirmation `/confirmation`
- Reçu `/recu`
- Contact `/contact`
- À propos `/a-propos`
- Comment ça marche `/comment-ca-marche`
- Devenir vendeur `/devenir-vendeur`
- CGV `/cgv`
- Confidentialité `/politique-de-confidentialite`
- Suivi `/suivi`
- Design system `/design-system`
- Mobile preview `/mobile-preview` (outil dev)
- Auth : `(auth)/login`, `(auth)/register`, `(auth)/forgot-password`, `(auth)/reset-password`
- Compte client : `/mon-compte`, `/mes-commandes`, `/mes-commandes/[id]`

## 3. Routes privées / espaces rôles

- Client : `/mon-compte`, `/mes-commandes`, `/mes-commandes/[id]`
- Vendeur : `/vendor`, `/vendor/produits`, `/vendor/commandes`
- Administrateur : `/admin`, `/admin/produits`, `/admin/categories`, `/admin/commandes`, `/admin/vendeurs`, `/admin/paiements`, `/admin/livraison`, `/admin/content` et sous-pages content
- Types de rôles confirmés dans `src/types/database.ts` : `admin`, `vendor`, `customer`, `driver`

Aucune suppression d’espace ou de capacité n’est autorisée.

## 4. API relevées

Groupes principaux sous `src/app/api` :

- Panier/commandes : `cart/quote`, `orders`, `order/recovery`
- Paiement : `payment/initiate`, `payment/confirm`, `payment/webhook`, `payment/methods`, `payment/mock/confirm`, `payment/kkiapay/verify`, `payment/saspay/verify`, `payment/saspay/webhook`
- Géographie/livraison : `geography/countries`, `geography/regions`, `geography/cities`, `delivery-zones`
- Admin : produits, catégories, vendeurs, commandes, notifications, delivery-zones, env-status
- Vendeur : produits, restauration produit, commandes
- Média : `media`, `media/[id]`, `products/stock`
- Communication/public : `newsletter`, `contact`, `notifications/dispatch`, `whatsapp/webhook`
- Content engine et cron cleanup

## 5. Composants et layouts

### Layout global

`src/app/layout.tsx` :

- Charge Google Fonts via `<link>` : Inter, Manrope, Fraunces, Cormorant Garamond.
- Fournit `AuthProvider`, `ToastProvider`, `Header`, `Footer`, `ScrollToTop`.
- Métadonnées actuelles encore géographiques/culturelles : « marketplace africaine », « talents africains », « premier marché est le Bénin ».

### Header / navigation

- `src/components/header.tsx` : composant serveur récupérant les catégories.
- `src/components/header-inner.tsx` : client, navigation desktop, dropdown Boutique, recherche, compte, panier, menu mobile.
- Panier : lien vers `/cart`; **aucun composant tiroir panier découvert**.
- Favoris : **aucune fonctionnalité favoris/wishlist relevée** dans l’audit grep ciblé.

### Footer

- `src/components/footer.tsx` + `footer-inner.tsx`.
- Thème public sombre, liens boutique/aide/contact/social existants.
- Mention branding actuelle : « La marketplace des créations d’Afrique » — à neutraliser.

### Accueil

Composants dans `src/components/home` :

- `HeroSection`
- `CategoryGrid`, `CategoryCard`
- `ProductGrid`, `ProductImage`
- `HowItWorks`
- `StorySection`
- `PromoBanner`
- `TrustEngagements`
- `NewsletterSignup`
- `CtaSection`
- `SectionHeader`
- `ScrollReveal` (IntersectionObserver, transitions CSS, `motion-reduce`)

Constats :

- Hero actuel : `Modern African Beauty Luxury`, « Rituels inspirés par l’Afrique », « au Bénin d’abord », fallback image `/images/hero-catalogue.webp` (photo intérieur mode, non cosmétique).
- Catégories : données Supabase réelles via `getHomeCategories()`.
- Nouveautés : `getNewProducts()` réel.
- « Meilleures ventes » home : `getBestSellers()` basé sur comptage `order_items`, limité aux 50 produits récents avant tri — à signaler comme heuristique, pas preuve commerciale parfaite.
- Newsletter : composant branché sur `/api/newsletter` + table `newsletter_subscribers`.
- Avis clients : aucun système avis produit relevé ; ne rien afficher.

### Catalogue

`src/app/products/page.tsx` :

- Recherche serveur par `ilike` sur `name` uniquement.
- Filtre catégorie par slug.
- Tri : nouveautés (`created_at`), prix asc/desc, nom A-Z, meilleures ventes (`best`) via agrégat/repli.
- Pagination serveur 24/page.
- Desktop : pills catégories + `SortSelect`.
- Mobile : `MobileFilterBar` (dropdowns compacts), pas bottom sheet.
- Aucun compteur par facette.
- Aucun filtre attribut structuré (texture, longueur, dentelle, teinte, etc.).
- État vide basique : « Aucun résultat / Essayez avec d’autres mots-clés », sans alternatives structurées.

### Fiche produit

`src/app/products/[slug]/page.tsx` + `ProductGallery` :

- Image principale + galerie vignettes + dialog/lightbox + vidéo si média vidéo présent.
- Nom, vendeur, prix, stock, description, catégorie, fil d’Ariane, JSON-LD.
- `AddToCartButton` quantité + ajout panier + toast.
- Produits similaires même catégorie.
- Pas de variantes structurées dans le modèle livré à la page.
- Pas d’ingrédients, conseils d’usage structurés, avis, promotion barrée, marque structurée.
- Pas de bouton d’achat fixe mobile dédié relevé dans le composant lu.

### Panier / checkout

- Panier : page `/cart`, `CartItemRow`, quantités, suppression, résumé.
- Checkout : formulaire, géographie dynamique pays/régions/villes, zones livraison, devis serveur `/api/cart/quote`, erreurs de champ, création commande.
- Paiement : page `/paiement` orchestre initiate + statuts ; redirection hébergée ou widget KKiaPay selon provider/méthode retournés.

## 6. Styles, tokens, animations existants

### Fichiers

- `src/app/globals.css`
- `tailwind.config.ts`
- Polices chargées dans `src/app/layout.tsx`

### Tokens actuels

- `--atemi-forest` / `--atemi-charcoal` : `#2B1F1B`
- `--atemi-ivory` : `#F8F4ED`
- `--atemi-terracotta` : `#BF6F5F`
- `--atemi-terracotta-text` : `#8E4A3D`
- `--atemi-sand` : `#E7DCCB`
- `--atemi-muted` : `#6C5B55`
- Sage conservé : `#D2DDBF`, surface `#EEF2E6`, texte `#3F4F3C`
- Rayons personnalisés, ombres, espacements 4px, durées 150/200ms.

### Constats

- Première passe cosmétique déjà appliquée aux tokens, mais **non conforme au nouveau brief géographique**.
- Utility `.texture-african` encore présente dans CSS — motif régional à retirer.
- Hero actuel utilise compteur visuel/cercle décoratif ; pas d’animation lourde nouvelle.
- `ScrollReveal` : apparition 700ms, `motion-reduce:transition-none` ; reduced-motion global présent en fin de CSS.

## 7. Modèle de données confirmé

Source principale : `src/types/database.ts`.

### Catégories

- `id`, `name`, `slug`, `description`, `image_url`, `parent_id`, `is_active`.
- Donc sous-catégories possibles par `parent_id`, mais les lectures publiques actuelles ne sélectionnent surtout que `id/name/slug/image_url`.

### Produits

- `id`, `vendor_id`, `category_id`, `name`, `slug`, `description`
- `supplier_price`, `selling_price`, frais/marge optionnels typés
- `deposit_rate`, `deposit_amount`, `remaining_amount`
- `stock`, `status`, `deleted_at`, timestamps.

**Absents du modèle typé actuel :**

- marque structurée
- attributs (longueur, texture, dentelle, densité, couleur, teinte, finition…)
- variantes
- prix barré/promotion structurée
- ingrédients
- avis
- type de peau / besoin / usage structurés

Conséquence : les filtres beauté avancés doivent être **conditionnés aux données réelles**. Aucun attribut ne doit être inventé.

### Images produit

- Table `product_images` : `image_url`, `alt_text`, `sort_order`, `is_primary`, `media_type`.
- Fallback générique SVG existant.

### Commandes / paiements

- `orders`, `order_items`, `payments`, `order_status_history`
- `payments.provider`, `provider_transaction_id`, `transaction_reference`, `payment_url`, `paid_at`, `webhook_received_at`, `verified_at`, `failure_reason`
- Panier et checkout conservent le modèle `full_payment` / dépôt historique côté types et RPC.

## 8. Supabase, RLS, RPC, migrations

Migrations relevées : 48 fichiers dans `supabase/migrations`, de `20260827180000_remote_baseline.sql` à `20261206100000_saspay_checkout_sessions.sql`.

Éléments confirmés par grep :

- RLS activée sur plusieurs tables, dont `idempotency_keys` et tables content-engine.
- Politiques admin/service_role/vendors/orders/products/media.
- Fonctions `get_my_role`, `is_admin`, `is_vendor`, `is_driver`, `get_my_vendor_id`.
- RPC commandes : `create_order`, `create_order_with_integer_xof_amounts`, `get_order_receipt`, `get_order_tracking`, `get_order_by_email`.
- RPC paiement : `confirm_deposit_payment`, et référence à `confirm_full_payment` dans la réconciliation SasPay.
- Durcissement `SECURITY DEFINER`, `search_path`, révocations PUBLIC/anon/authenticated et grants service_role ciblés.
- Table `saspay_checkout_sessions` créée localement dans la migration non suivie `20261206100000` ; **application distante non vérifiée et non autorisée dans cette mission**.

Aucune migration distante lancée.

## 9. Phase 2 intégrée — audit paiements

### Fournisseurs présents

| Fournisseur | Adaptateur | Config | Routes | État audité |
|---|---|---|---|---|
| Mock | `providers/mock.ts` | fallback dev | initiate + mock/confirm | Dev uniquement ; interdit en production par config |
| FedaPay | `providers/fedapay.ts`, `fedapay-api.ts` | `PAYMENT_API_KEY`, `PAYMENT_API_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `PAYMENT_FEDAPAY_LIVE_ENABLED` | initiate, webhook, confirm | Complet côté initiation ; sandbox/live gardés |
| KKiaPay | `providers/kkiapay.ts` + SDK | `KKIAPAY_PUBLIC_KEY`, `KKIAPAY_PRIVATE_KEY`, `KKIAPAY_SECRET_KEY`, `KKIAPAY_SANDBOX`, `KKIAPAY_ALLOW_SANDBOX_PRODUCTION` | initiate widget, verify dédié | Complet ; vérification historique indépendante ajoutée précédemment |
| SasPay | `providers/saspay.ts` | `SASPAY_MODE`, `SASPAY_API_KEY_SANDBOX`, `SASPAY_API_KEY_LIVE`, `SASPAY_WEBHOOK_SECRET`, `SASPAY_LIVE_ENABLED` | verify + webhook + reconciliation | **Incomplet : initiation non branchée** |

### Points conformes

- Validation serveur des montants depuis la ligne paiement/order en base.
- Statuts d’éligibilité avant appel fournisseur.
- Idempotence via clés persistantes sur initiate/confirm/webhooks.
- SasPay : HMAC SHA-256 `timestamp.payload`, tolérance 300s, `timingSafeEqual`.
- FedaPay webhook : HMAC + comparaison temps constant relevés.
- SasPay : vérification transaction distante, devise XOF, direction inbound, type paiement, référence/description.
- Réconciliation SasPay : session locale, pas d’activation sur simple retour frontend, confirmation RPC après vérification.
- KKiaPay : réclamation atomique `provider_transaction_id` dans verify route.
- Garde-fous sandbox/live par fournisseur.

### Défaut critique SasPay

1. `SasPayPaymentProvider.createCheckoutSession()` n’est appelé qu’en test.
2. `src/app/api/payment/initiate/route.ts` ne contient aucune branche `config.provider === 'saspay'`.
3. Après KKiaPay et mock, le code retombe sur FedaPay puis :
   - si `config.provider !== 'fedapay'`, retour `501` « Aucun fournisseur de paiement reel configure ».
4. La page `/paiement` ne traite que KKiaPay, mock ou `payment_url` générique ; elle redirigerait si initiate renvoyait `payment_url`, mais initiate ne le fait pas pour SasPay.
5. `getPaymentMethods()` expose SasPay pour BJ, CI, TG, alors que `createCheckoutSession()` rejette tout pays autre que `BJ`.

**Correction future nécessaire, à traiter comme changement paiement sensible documenté :** brancher l’initiation SasPay dans `/api/payment/initiate` en réutilisant la session durable `saspay_checkout_sessions`, le retour `payment_url`, l’idempotence existante, les contrôles d’éligibilité et la réconciliation actuelle. Aucun paiement réel pendant la refonte. Aucun changement de fournisseur.

### Brevo

- `src/lib/email.ts` implémente Brevo via `BREVO_API_KEY`.
- En l’absence de clé, comportement dev décrit dans le code : log au lieu d’envoi.
- Présence réelle de la clé en production **non vérifiée** (valeurs volontairement non lues).

## 10. Variables d’environnement — noms uniquement

Noms relevés dans le code source :

```text
BREVO_API_KEY, CONTENT_ENGINE_ENABLED, CONTEXT, CRON_SECRET, DEPLOY_PRIME_URL,
EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME, FACEBOOK_APP_ID,
KKIAPAY_ALLOW_SANDBOX_PRODUCTION, KKIAPAY_PRIVATE_KEY, KKIAPAY_PUBLIC_KEY,
KKIAPAY_SANDBOX, KKIAPAY_SECRET_KEY,
NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_ATEMI_SUPABASE_ENV, NEXT_PUBLIC_CONTACT_ADDRESS,
NEXT_PUBLIC_CONTACT_CITY, NEXT_PUBLIC_CONTACT_COUNTRY, NEXT_PUBLIC_CONTACT_EMAIL,
NEXT_PUBLIC_CONTACT_PHONE, NEXT_PUBLIC_FACEBOOK_URL, NEXT_PUBLIC_INSTAGRAM_URL,
NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY,
NEXT_PUBLIC_SUPABASE_SANDBOX_URL, NEXT_PUBLIC_SUPABASE_URL,
NODE_ENV, PAYMENT_API_KEY, PAYMENT_API_SECRET, PAYMENT_FEDAPAY_LIVE_ENABLED,
PAYMENT_PROVIDER, PAYMENT_WEBHOOK_SECRET,
SASPAY_API_KEY_LIVE, SASPAY_API_KEY_SANDBOX, SASPAY_LIVE_ENABLED, SASPAY_MODE,
SASPAY_WEBHOOK_SECRET, SUPABASE_SANDBOX_SERVICE_ROLE_KEY, SUPABASE_SERVICE_ROLE_KEY,
TIKTOK_CLIENT_KEY, UPSTASH_REDIS_REST_TOKEN, UPSTASH_REDIS_REST_URL, URL,
VERCEL, VERCEL_ENV, VERCEL_URL, WHATSAPP_API_TOKEN, WHATSAPP_API_URL,
WHATSAPP_APP_SECRET, WHATSAPP_PROVIDER, WHATSAPP_VERIFY_TOKEN
```

Aucune valeur n’est reproduite ici.

## 11. Tests et scripts

- Jest : 134 suites / 830 tests dans l’état vérifié juste avant la création de la branche.
- Zones couvertes : paiement, sécurité, checkout, panier, commande, produits, a11y, design, SEO, business, géographie.
- Scripts build/lint/typecheck confirmés dans `package.json`.
- Baseline vérifiée sur la même tête avant audit :
  - `npm run typecheck` : PASS
  - `npm run lint` : PASS
  - `npx jest --runInBand --silent` : PASS, 134/134, 830/830
  - `npm run build` : PASS
  - Lighthouse accueil : 100 accessibilité, 100 best practices, 100 SEO après correction contraste footer
  - Échecs intermittents de timeout observés sous charge sur checkout/tracking/vendor ; re-tests isolés passés.

Ces résultats sont l’état de base à ne pas confondre avec les futurs tests de refonte.

## 12. Éléments dépassés / à remplacer

- Branding géographique/culturel dans hero, métadonnées, footer, StorySection, à-propos, OpenGraph, prompts IA internes.
- Hero fallback `/images/hero-catalogue.webp` : visuel de boutique mode générique, non adapté à une promesse beauté premium.
- Utility CSS `.texture-african`.
- Ancienne direction « Modern African Beauty Luxury » et palette brun/terracotta précédente, à remplacer par « Atelier » recommandé.
- Surcharge de polices : Inter + Manrope + Fraunces + Cormorant Garamond chargées simultanément.
- Catalogue : recherche par nom uniquement, pas de tolérance faute/adaptativité par attribut, pas de compteurs, pas d’alternatives riches en empty state.
- Panier : pas de tiroir latéral.
- Fiche produit : pas de bouton d’achat fixe mobile dédié relevé, pas de zoom/pin signalé au-delà de la galerie/lightbox existante.

## 13. Éléments à conserver impérativement

- Accès données Supabase et RLS.
- RPC commandes/paiements et historique statuts.
- Moteur panier Zustand et persistance.
- Checkout géographique dynamique et devis serveur.
- Adaptateurs FedaPay, KKiaPay, SasPay, mock.
- Vérification historique KKiaPay sous SasPay actif.
- Webhooks signés et idempotence.
- Espace client, vendeur, admin et leurs capacités.
- Newsletter fonctionnelle.
- Galerie produit et lightbox.
- Tests existants, sans désactivation.

## 14. Risques identifiés

| Risque | Gravité | Traitement prévu |
|---|---|---|
| SasPay init absent alors que provider exposé en checkout | Critique paiement | Phase 6 : brancher initiation durable + tests mock/sandbox, sans paiement réel |
| SasPay exposé CI/TG mais provider BJ only | Élevée | Restreindre l’exposition publique ou documenter/brancher selon pays réel supporté |
| Branding géographique non conforme nouveau brief | Élevée design | Neutraliser hero, métadonnées, footer, à-propos, OpenGraph, Story, prompts |
| Faux attributs beauté inventés | Élevée conformité | Filtres uniquement si champs/données existent |
| Photos produit absentes/licence inconnue | Élevée | Placeholders propres + liste de visuels à fournir |
| Surcharge polices | Moyenne perf | Réduire familles/graisses en Phase 5 |
| Tests timeout sous charge | Moyenne QA | Rejouer isolé + suite complète, ne pas masquer |
| Dependency audit moderate dev-only | Moyenne | Pas de `--force` ; production audit séparé |

## 15. Conclusion Phase 1

Le socle est sain côté tests/build, mais la refonte précédente **n’est pas conforme** au nouveau positionnement. La Phase 6 doit donc être une vraie refonte « Atelier », neutre géographiquement, pilotée par les données réelles, avec correction documentée du branchement SasPay.
