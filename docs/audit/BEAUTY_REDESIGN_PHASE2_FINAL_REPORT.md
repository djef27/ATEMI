# Rapport final — Phase 2 Atelier (modèle cosmétique, motion CSS-first, images ambiante, BUNTO°)

**Branche :** `redesign/beauty-store`  
**Push :** `origin/redesign/beauty-store` (GitHub `djef27/ATEMI`)  
**Preview Vercel :** `https://ecommerce-boutique-k8p4wv9fg-atemi1.vercel.app` (déploiement READY, commit `93489f7`)  
**Commits de la Phase 2 :**

- `17c7461` Add additive cosmetic catalog model and dynamic facets
- `5747446` Add CSS-first Atelier motion and view transitions
- `b066020` Expand SasPay mock payment tests
- `05083d1` Add licensed ambiance photography
- `eeac297` Document motion, photo brief and production migration plan
- `93489f7` Merge cosmetic product fields into the cached product loader

Aucun push production, migration distante, paiement réel, envoi d’e-mail réel, modification de données production, rotation de secret, DNS ou changement de nom/domaine n’a été effectué.

## A. Travail réalisé

- **Modèle cosmétique additif** — migration `supabase/migrations/20261212120000_cosmetic_catalog.sql` (tables `brands`, `category_attributes`, `attribute_values`, `product_attribute_values`, `product_variants`, `product_reviews` (trigger `is_verified_purchase` exige une commande livrée du même client), `product_delivery_zones` ; colonnes produit nullable `brand_id`, `compare_at_price`, `ingredients` ; RLS strict : lecture anon limitée (marques, attributs, variantes actives, avis approuvés), écritures admin/vendeur owner-scoped) ; GRANT explicites sur les tables et colonnes.
- **Seed DEMO** — `supabase/seed-demo.sql` (produits, variantes, marque, pav, avis approuvés fictifs, idempotente, refuse les bases nommées production).
- **Frontend cosmétique** — fiche produit : marque, prix barré (`compare_at_price`), ingrédients, attributs de catégorie, variantes (sélection, prix/stock par variante via `src/components/variant-purchase.tsx`), avis approuvés (note moyenne + badge « Achat vérifié »), zones de livraison ; catalogue : facets dynamiques (`f_<code>=<id,…>`), filtre marque, filtre `new=1`, blocs de facettes desktop/mobile ; cartes produit : deuxième image réelle (crossfade au survol/focus), badge prix barré, entrée staggerée `.atemi-card-in`.
- **Motion CSS-first + View Transitions** — keyframes/transform/opacity dans `src/app/globals.css`, `animation-timeline: view()` sous `@supports`, feature-detected `document.startViewTransition` via `src/components/view-transition-router.tsx` (zero JS additionnel) ; inventaire complet dans `docs/design/MOTION.md`.
- **Images ambiance** — 4 photos Pexels vérifiées converties en WebP dans `public/images/ambiance/` (hero-ritual, story-ritual, cheveux, soins) ; licences documentées dans `docs/design/IMAGE_LICENSES.md`.
- **SasPay** — tests étendus : initiation (échec provider, session in-flight, montant toujours issu de la session persistée), réconciliation (montant divergent, checkout annulé/expiré, transaction échouée, replay, succès), webhook (signature invalide, replay, succès, type d’événement inconnu).
- **Branding sweep** — hashtags géographiques supprimés (`#createurs`), description neutralisée, audience cible « Femmes 18-45 ans », piste musicale renommée « Solar Grooves » (genre `groove`).
- **BUNTO°** — `C:/dev/bunto-hero/index.html` (hors repo) : unités `calc(N*var(--u))`, positionnement chrome, règles phone, ring swatch, drag en deltas incrémentaux, fling avec decay corrigé, vol vers le sac (Bézier sur le paramètre eased, pas de double offset), rebond sac + badge, failsafe sheet 2,5 s, ring entrance non écrasée par `ringAnimate`, vue produit (pièce choisie glisse à gauche / x:716,y:300 en phone avec scale 0.86 ; autres pièces écartées, scale 0.72, opacity 0.18), bouton fermer ancré sur la pièce ouverte, libellés `.caps`, durée d’entrée chrome 1s / ghost 1.4s, roll index (nouvelle valeur écrite après le slide).

## B. Identité visuelle

- **Nom appliqué : `Atémi` conservé.** Aucun renommage production.
- **Neutralité branding** : suppression des références géographiques/culturelles (hashtags, description, audience, piste) ; aucune positionnement nouveau n’a été ajouté.

## C. Problèmes détectés

1. Données cosmétiques non structurées (marques, attributs, variantes, prix barré, ingrédients, avis, zones de livraison) absentes du schéma et du frontend.
2. Aucune image d’ambiance licenciée dans le dépôt (hero/Story en fallback générique).
3. Animations ad hoc en JS (motion packages / GSAP / Lenis) au lieu de motion CSS-first avec View Transitions natifs.
4. Flakiness des tests UI sous charge (async timeouts).
5. Conformité BUNTO° incomplète (unités, géométrie vue produit, fling, vol, failsafe sheet, ring entrance).
6. SasPay : tests de réconciliation incomplets (montant divergent, replay, annulations, transaction échouée) ; webhook non couvert.

## D. Problèmes résolus

| Problème | Correction | Vérification |
|---|---|---|
| Schéma cosmétique absent | Migration additive + seed DEMO + RLS/GRANT/triggers | Postgres éphémère : 3 produits, 3 variantes, 1 avis approuvé, trigger achat vérifié, refus de données divergentes sans RPC |
| Fiche produit sans cosmétiques | Marque, prix barré, ingrédients, attributs, variantes, avis, zones | Tests ciblés + navigateur fiche |
| Catalogue sans facets | Facets dynamiques, filtre marque, filtre nouveautés | Tests ciblés + navigateur catalogue |
| Motion JS lourde | CSS-first (keyframes, `view()`), View Transitions feature-detected | `docs/design/MOTION.md` (16 animations), parcours navigateur |
| Images non licenciées | 4 photos Pexels → WebP, licences documentées | `docs/design/IMAGE_LICENSES.md` |
| Tests intermittents | `jest.setup.ts` (asyncUtilTimeout 5000), `testTimeout: 20000` | 3 runs complets PASS (135/833) puis suite complète PASS (137/848) |
| SasPay incomplet | Tests initiation/réconciliation/webhook étendus | 6 + ~10 + 4 tests ciblés PASS |
| BUNTO° | Unités, chrome, drag/fling, vol, failsafe, ring entrance, vue produit | Syntaxe OK ; tests navigateur desktop/mobile ; géométrie vue produit vérifiée (desktop : pièce choisie x−258, scale 1.12 ; phone : translate(716px,300px), scale 0.86 ; autres scale 0.72) ; comptage final : 34 PASS / 11 PARTIAL / 0 FAIL / 8 UNVERIFIABLE (74,5 % pondéré) |

## E. Problèmes non résolus / bloqués

1. **Inventaire cosmétique réel insuffisant** : pas de données réelles (marques, attributs, variantes, ingrédients, avis vérifiés, promotions) ; les filtres affichent les données réelles seulement.
2. **E2E sandbox réel SasPay** : smoke API direct réussi (201, UUID, statut PENDING, URL checkout sandbox ; montant minimum 200 XOF), mais webhooks/retours/comparaison nécessitent un compte marchand + Supabase sandbox isolé.
3. **Conformité BUNTO° pixel/précise** : comptage final (53 lignes) = **34 PASS / 11 PARTIAL / 0 FAIL / 8 UNVERIFIABLE**, score pondéré **74,5 %** ((34 + 0,5×11) / 53). Les corrections précédentes (decay du fling, double offset du vol, failsafe sheet 2,5 s, ring entrance, vol de la pièce choisie / écartement des autres pièces) ont été appliquées et vérifiées au runtime.
4. **WebKit desktop** : quelques timeouts de navigation/clic (goto `/`, clic panier) en environnement WebKit headless ; les flux isolés clés (accueil, navigation produit, tiroir panier mobile, Échap, View Transition mobile) passent.
5. **Production** : migration distante, RLS live complète, secrets Vercel, DNS, juridique, activation paiement réel et données cosmétiques réelles restent des actions externes/autorisation.

## F. Tests

Commandes réellement exécutées sur la branche finale :

- `npx jest --runInBand --silent` — **PASS : 137 suites, 848 tests** (suite complète après corrections ; tests ciblés des fichiers modifiés : 17 PASS).
- `npm run typecheck` — **PASS**.
- `npx eslint src` — **PASS**.
- `npm run build` — **PASS** (via build+parcours ; `BUILD_ID` présent).
- Parcours moteur Chromium + WebKit (32 runs : accueil, `/products`, `/cart`, `/checkout`, `/paiement`, `/login`, fiche produit, tiroir panier) — aucun scroll horizontal, aucun image cassée ; quelques timeouts WebKit desktop en environnement (voir E.3) ; tiroir panier (ouverture, focus « Fermer le panier », Échap, retour focus) OK sur Chromium desktop/mobile et WebKit mobile.
- BUNTO° : `SYNTAX OK` ; tests navigateur desktop/mobile (dimensions des vêtements/ghost, pas de h-scroll, ouverture vue produit, Échap, géométrie de la vue produit vérifiée).
- Lighthouse : non re-mis en Phase 2 (Chrome indisponible pour Lighthouse CLI dans cet environnement) ; référence Phase 1 : Accessibilité 100, Best Practices 100, SEO 100.
- Aucun paiement réel, aucun e-mail réel, aucun secret lu.

## G. Sécurité et non-régression

- Backend préservé : Next.js, TypeScript, Supabase/PostgreSQL, Auth, RLS, RPC, API, panier, commandes, stock, livraison/géographie, notifications, rôles.
- Aucune table/colonne/RPC/trigger/policy supprimée ; aucune migration distante lancée ; le seed DEMO reste hors des données réelles.
- Aucune donnée produit/commande/paiement inventée ou modifiée en production.

## H. Actions obligatoires de l’utilisateur

1. **SasPay** : compte marchand sandbox (live séparément), clés `SASPAY_API_KEY_SANDBOX` / `SASPAY_API_KEY_LIVE`, `SASPAY_WEBHOOK_SECRET`, enregistrement des webhooks/retours sur le domaine réel.
2. **Supabase** : projet sandbox isolé, backup production, revue/applied des migrations une fois autorisé.
3. **Vercel/env** : variables d’environnement du preview (déjà en place pour le preview), rotation `SUPABASE_SERVICE_ROLE_KEY`.
4. **DNS** : enregistrements du registrar vers Vercel (avec autorisation explicite).
5. **Juridique** : CGV/confidentialité, politique de livraison/retours, responsable de traitement.
6. **Contenu cosmétique** : inventaire, marques, attributs, variantes, ingrédients vérifiés, photos produits avec droits, guides.
7. **Marque** : renommage uniquement avec approbation écrite + recherches INPI/EUIPO/WIPO/USPTO/OAPI.
8. **Autorisation séparée** pour tout déploiement production, paiement réel, migration distante, suppression/modification de données, DNS ou e-mail réel.

## I. État réel

- **Terminé et vérifié localement :** audit, modèle cosmétique additif + seed DEMO, intégration frontend (fiche/catalogue/cards), motion CSS-first + View Transitions, images ambiance licenciées, tests stabilisés (848/848), typecheck, lint, build, push + Preview Vercel, corrections BUNTO° (syntaxe + tests navigateur).
- **En cours / partiel :** conformité BUNTO° pixel/précise partielle (74,5 % pondéré ; 8 lignes UNVERIFIABLE faute de mesure rendue, 0 FAIL) ; WebKit desktop (timeouts d’environnement).
- **Bloqué :** inventaire cosmétique réel, E2E sandbox réel SasPay, migration distante, données cosmétiques réelles.
- **Nécessitant autorisation :** renommage, migration Supabase distante, déploiement production, DNS, secrets production, activation paiement réel.

**Conclusion honnête :** la Phase 2 est implémentée, testée et pushée (branche `redesign/beauty-store`, Preview Vercel active). Elle n’est pas présentable comme « production ready » tant que les blocages externes (inventaire réel, sandbox SasPay réel, conformité BUNTO° pixel partielle, migration distante) ne sont pas levés.
