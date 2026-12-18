# Audit final structuré — Phase 6 (correction du produit vedette, déblocages, préparation production)

**Date :** 2026-12-14 · **Branche :** `redesign/beauty-store` · **Tête :** `9cef606` (poussée) · **Preview finale :** https://ecommerce-boutique-5jti33adn-atemi1.vercel.app (READY, commit `9f9c3db` ; parcours complets rejoués sur `gk0727h0n` au même code fonctionnel hors CSP).

## 1. Résumé exécutif — **NON PRÊT** (prêt sous conditions techniques, bloqué par les données et les autorisations)

Le code est sain et vérifié (suite complète verte ×3, parcours deux moteurs verts, hero corrigé par le code, CLS 0,008, INP < 200 ms en médiane). La mise en production reste **NO-GO** pour cinq risques principaux :

1. **Données démo en vitrine (P0)** : le produit vedette historique (`gghhdd`, image TikTok/IPTV hors sujet) est toujours actif en base — masqué du hero par le code, mais toujours présent en catalogue/fiche et améliorable uniquement par l'opérateur.
2. **Aucune donnée réelle** : 10 produits de test (noms gibberish, sept.–oct. 2026), aucune variante/prix barré/avis — les sections cosmétiques sont prêtes mais vides.
3. **Sandbox local impossible dans cet environnement** : Docker ne peut pas tirer les images Supabase restantes (DNS des registres) et les migrations seules ne reconstruisent pas le schéma (baseline vide) → comptes/rôles/variantes non testables en réel.
4. **LCP lab > 2,5 s** malgré les optimisations (3,1–4,5 s médians throttlés) et **aucun score Lighthouse officiel** (outil bloqué en local ; workflow CI livré, lancement manuel requis faute de `gh`).
5. **Production non autorisée** : migration distante, DNS, secrets, paiement live et juridique restent à l'opérateur (runbooks livrés).

## 2. Périmètre et méthode

- **Branche/commits :** `redesign/beauty-store`, commits Phase 6 `f37c993` → `9cef606` (voir annexe).
- **Preview testées :** `gk0727h0n` (parcours complets 36/36 à chaud) et `5jti33adn` (console/hero vérifiés après correctif CSP).
- **Environnements :** dev local `next start` (base partagée `hmjvjepmnvtoabddsxeu`, lecture seule pendant mes tests) ; tentative sandbox Docker locale (conteneur Postgres seul — voir §4) ; Preview Vercel (même base partagée).
- **Navigateurs :** Chromium 1243 + WebKit 2359 headless (Playwright), desktop 1280×800 et mobile 412×915.
- **Skills utilisées :** `frontend-design` (§3.5 revue polish, corrections kickers/CTA) ; `webapp-testing` (méthode reconnaissance-puis-action : attentes sur sélecteurs réels après `load`, capture console — a permis de distinguer cold-starts et vrais échecs) ; `atemi-ecommerce-recette` (checklist locale appliquée à chaque chantier). Registre complet : `docs/skills/SKILLS_REGISTER.md`.

## 3. Registre des constats

| ID | Domaine | Description | Sévérité | Statut | Preuve | Action restante |
|---|---|---|---|---|---|---|
| F-01 | Contenu | Image vedette TikTok/IPTV hors sujet (hero historique, carte catalogue, fiche) | P0 | Résolu par le code (hero/catalogue vedette) ; donnée toujours en base | Captures avant Phase 5 ; commits §3.1A ; tests hero/featured ; capture Preview finale (hero ambiance) | Opérateur : désactiver/remplacer le produit démo en base (§3.1B non applicable par l'agent) |
| F-02 | Données | 10 produits de test gibberish actifs, catégories génériques hors positionnement | P0 | Non résolu (externe) | Inventaire REST Phase 6 Étape 0 (créés sept.–oct. 2026) | Inventaire réel via l'outil d'import livré (§3.6) |
| F-03 | Données | Aucune variante / prix barré / avis en base ; INP variante non mesurable | P1 | Non résolu (externe) | DOM fiche : 0 élément variante (mesuré 2 moteurs) | Seed DEMO sur sandbox (impossible ici §4) ou données réelles |
| F-04 | Performance | LCP lab 3,1–5,4 s > cible 2,5 s malgré optimisations | P1 | Résolu partiellement | Tableaux §6 ; mesures avant/après par levier | Payload HTML/RSC, cache catalogue, région — arbitrage opérateur |
| F-05 | Performance | Aucun score Lighthouse officiel (NO_NAVSTART local, quota PSI 429) | P1 | Non résolu (externe) | 5 tentatives documentées Phases 3-5 ; workflow CI livré non lançable sans `gh` | Lancement manuel du workflow ou pagespeed.web.dev par l'opérateur |
| F-06 | Environnements | Sandbox Supabase local impossible (DNS Docker registres + baseline migrations vide) | P1 | Non résolu (environnement) | Logs `supabase start` (auth.docker.io lookup) ; baseline = marqueur sans SQL | Corriger le DNS/proxy Docker Desktop, ou fournir un projet sandbox |
| F-07 | Fonctionnel | Parcours authentifiés (client/vendeur/admin) non rejoués en réel | P1 | Résolu partiellement | Matrice §5 : Jest + redirections prouvées ; actions session non testées | Sandbox fonctionnel (F-06) puis rejeu §3.3 |
| F-08 | Fonctionnel | Focus premier champ en erreur au checkout : Jest PASS, navigateur Phase 5 = BODY | P2 | Non résolu | Matrice checkout PARTIEL ; suite Jest checkout verte | Rejeu navigateur avec panier + géographie remplis sur sandbox |
| F-09 | UI | Erreur console « vercel.live bloqué par CSP » sur Preview | P2 | Résolu et vérifié | CSP Preview-only ; console Preview finale = 0 erreur mesurée | Aucune (production inchangée) |
| F-10 | Sécurité | Aucun secret dans l'arbre suivi ni marqueur de clé réelle dans l'historique scanné | — | Résolu et vérifié | Scan 1 114 fichiers = 0 valeur ; `PAYMENT_PROVIDER` absent/mock lève une erreur en production | Rotation des secrets par l'opérateur avant prod |
| F-11 | Accessibilité | Focus clavier, Échap, reduced-motion vérifiés deux moteurs | — | Résolu et vérifié | Parcours Preview 36/36 ; suites a11y vertes | Axe automatisé non rejoué faute de Lighthouse (F-05) |
| F-12 | Contenu | Copies géographiques restantes : coordonnées footer (factuel), CGV (juridiction), données géographiques fonctionnelles | P2 | Résolu partiellement | Grep §4.7 Phase 5 + neutralisation devenir-vendeur | Validation juridique des CGV par l'opérateur |
| F-13 | Catalogue | Premier hit catalogue post-déploiement observé > 90 s (cold-start extrême, 1 occurrence) | P2 | Non résolu | Timeouts Chromium 1ers parcours Preview (2 déploiements), puis normal (~16 s) | Surveillance monitoring ; préchauffage éventuel |
| F-14 | Tests | Écart 848 → 839 → 861 expliqué et couvert | — | Résolu et vérifié | `PHASE5_TEST_COUNT_RECONCILIATION.md` + 10 assertions restaurées ; suites 141/861 ×3 | Aucune |

## 4. Sécurité des données

Document complet : `docs/audit/PHASE6_DATA_SAFETY.md` (Étape 0, avant toute modification).

- **Base utilisée :** projet `hmjvjepmnvtoabddsxeu.supabase.co` — la même pour dev local, Preview et tests (mocks). Classée **partagée** par prudence (aucun sandbox distinct configuré).
- **Données créées par mes sessions (Phases 2-6) :** aucune identifiée — paniers uniquement en `localStorage` de navigateurs de test, aucun compte/commande/produit/upload créé, aucun e-mail ou paiement déclenché (preuve par audit des scripts d'action archivés + inventaire anon : les 10 produits datent de sept.–oct. 2026, antérieurs à mes sessions). Limite dite : la vérification directe `orders`/`auth.users` est refusée en anon (RLS 401) et la clé service_role ne doit pas être lue.
- **Nettoyage §3.2 :** non applicable — aucune ligne prouvée comme créée par mes tests ; rien n'a été supprimé. Comptages avant/après non requis (aucune écriture).
- **Garde-fou ajouté :** `jest.setup.ts` refuse de démarrer les suites E2E (`ATEMI_E2E=1`) si `NEXT_PUBLIC_SUPABASE_URL` pointe un hôte non local/non sandbox ; les futurs E2E (§3.3) devront passer par là.
- **Produit vedette :** action par le code uniquement (§3.1A) — hero toujours sur l'image d'ambiance statique licenciée ; carte vedette uniquement si marqueur admin + catégorie beauté + stock + image valide + non-DEMO (défense en profondeur dans la page **et** dans le composant). **Aucune donnée modifiée** : les conditions §3.1B n'étaient pas toutes prouvables (§Étape 0). **Retour arrière :** sans objet (aucune écriture) ; le retour du hero produit serait un revert du commit `1ab14ab`.
- **Sandbox tenté (§3.3)** : conteneur Postgres local démarré, migrations appliquées point par point — échec structurel documenté (baseline vide + images gotrue/kong non tirables, DNS Docker). Conteneur supprimé après essai ; aucune donnée locale conservée.
- **Sauvegardes `backups/phase6/` :** non produites — aucune opération d'écriture n'a été menée (pas d'export nécessaire ; l'inventaire lecture seule est consigné dans le document Étape 0).

## 5. Fonctionnel

Matrice détaillée : `docs/qa/FEATURE_TEST_MATRIX.md` (mise à jour Phase 6 ci-dessous). Totaux des lignes de la matrice : **PASS 23 · PARTIEL 10 · NON TESTABLE 9** (sur 42 lignes).

| Domaine | PASS | PARTIEL | NON TESTABLE | Commentaire Phase 6 |
|---|---:|---:|---:|---|
| Navigation | 7 | 0 | 1 (page 500) | Redirections non-auth mesurées |
| Catalogue | 5 | 2 | 1 (facettes) | Filtre INP mesuré Phase 6 |
| Produit | 6 | 1 | 2 (variantes, promo) | Hero vedette corrigé (§3.1A) |
| Panier | 5 | 1 | 0 | Suppression : Jest seule |
| Checkout | 0 | 3 | 1 | Focus navigateur à réconcilier (F-08) |
| Comptes | 0 | 3 | 2 | Sans session réelle (F-06) |
| Vendeur/Admin | 1 | 4 | 0 | Actions authentifiées non rejouées |
| RLS | 0 | 1 | 0 | Suites sécurité vertes ; tests négatifs réels bloqués par F-06 |
| Transverses | 6 | 0 | 0 | Clavier, reduced-motion, responsive, console, images, perf |

## 6. Performance

Conditions : mobile 412×915 throttlé CPU 4× + Slow 4G (CDP), médiane de 5 (CLS/LCP), médiane de 3 (INP). Détails par levier dans le rapport Phase 5 et `docs/audit/PHASE4_BASELINE.md`.

| Métrique | Baseline Phase 5 (médiane) | Après Phase 6 | Gain restant estimé |
|---|---|---|---|
| LCP accueil | 4 264 ms | 4 996 ms (médiane bruitée, 2 sessions : 8 328 / 4 884 avec imports dynamiques retirés depuis) | HTML/RSC plus léger, préchargement image hero déjà en place |
| LCP catalogue | 5 300 ms | 5 368 ms (chaîne cosmétique parallélisée — effet < bruit lab) | Cache/ISR catalogue, index, région |
| LCP fiche | 3 628 ms | 3 556 ms | idem |
| CLS (3 pages) | 0,008 | 0,008 (inchangé, re-vérifié) | — |
| INP filtre (tri/cat.) | non mesuré | 48 ms desktop / 96 ms mobile (échantillons capturés) | — |
| INP variante | non mesurable | toujours non mesurable (aucune donnée) | Sandbox F-06 |

**Scores officiels : aucun** — Lighthouse local bloqué (`NO_NAVSTART`, 5 méthodes sur 2 phases), PageSpeed API en quota 429 sans clé, CrUX sans domaine déployé. Workflow `.github/workflows/lighthouse-ci.yml` livré (manuel, URL Preview en entrée, 3 runs, artefacts) : non lancé depuis l'agent faute de CLI `gh` — à lancer par l'opérateur (Actions → « Lighthouse CI (Preview measure) » → preview_url = Preview finale), ou mesure manuelle sur pagespeed.web.dev (Preview publique vérifiée en 200 sans authentification).

## 7. Qualité visuelle et contenu

Revue `frontend-design` + corrections Phase 5 conservées ; captures après Phase 6 : hero d'ambiance statique (plus de dépendance à la donnée vedette), carte vedette masquée sans trou (carte catalogue de repli, CLS inchangé 0,008). **Audit images automatique** (scroll complet, 2 moteurs en local) : 28 images accueil / 14 catalogue / 3 fiche — **0 cassée**, ratios réservés partout ; les seuls contenus hors sujet sont les images des produits démo en base (fiche `gghhdd` et vignettes associées — donnée opérateur, F-01). OG : image générée neutre (« Atémi — Beauté, soins et accessoires »). Contenus DEMO : suffixe `demo-`/`DEMO` exclus de la vedette et du sitemap par le code ; le seed reste bloqué hors sandbox par ses propres gardes.

## 8. Accessibilité et compatibilité

- **Clavier :** Échap ferme tiroirs/menus avec retour de focus mesuré (Preview, 2 moteurs) ; focus-visible présent sur les contrôles clés ; suites a11y vertes (dont hydratation).
- **Reduced-motion :** durées forcées ~0 mesurées en émulation Chromium + WebKit (Phase 4, inchangé) ; suite automatisée verte.
- **Écarts Chromium/WebKit réels :** aucun écart fonctionnel restant après correctifs (hydratation footer corrigée était WebKit-visible en Preview) ; les seuls écarts observés sont les cold-starts du premier parcours (timing, pas de rendu).
- **Responsive :** 412×915 et 1280×800 rejoués partout ; tablette non rejouée dédiée (breakpoints intermédiaires couverts par les suites).

## 9. Sécurité applicative et paiements

- **Audit npm production : 0 vulnérabilité** (Phase 5, inchangé — aucune dépendance ajoutée en Phase 6 hors outillage CI en YAML).
- **Secrets :** scan de l'arbre suivi (1 114 fichiers) = 0 valeur de clé ; historique scanné par motifs = aucun secret réel (seuls des littéraux de préfixe en tests). Aucun secret lu par l'agent.
- **En-têtes :** CSP/HSTS/`X-Content-Type-Options`/`Referrer-Policy`/`Permissions-Policy`/COOP présents ; correctif Phase 6 limité à la Preview (`vercel.live` autorisé uniquement si `VERCEL_ENV=preview`, production inchangée — vérifié console Preview = 0 erreur).
- **RLS :** suites sécurité vertes en Jest (37 fichiers) ; tests négatifs réels en base non rejoués (F-06) — la revue des policies reste dans le runbook.
- **Paiements :** SasPay mocks 34/34 (Phase 3, rejoués verts en suite complète) ; **garde-fou live vérifié dans le code** : `PAYMENT_PROVIDER` absent ou `mock` en environnement production lève une erreur bloquante — aucun live accidentel possible par défaut. Sandbox réel toujours en attente des identifiants opérateur (§11).

## 10. Régression

- **Jest ×3 consécutifs sur le code final : 141 suites / 861 tests PASS ×3** (runs de 243 s / 263 s / 286 s).
- **Écart vs Phase 5 (849) : +12 tests** = suite `featured` (8) + suite hero Phase 6 (4) ; les 3 échecs intermédiaires des runs pré-correctifs (assertions hero/catalogue alignées sur le nouveau comportement §3.1A) ont été corrigés par mise à jour d'assertions documentée, pas par suppression.
- **Typecheck PASS · ESLint complet PASS · Build production PASS** (88 pages) · audit npm 0 (voir §9).

## 11. Ce qui dépend de moi (opérateur)

| # | Action | Pourquoi | Durée estimée | Outillage livré |
|---|---|---|---|---|
| 1 | **Désactiver/remplacer le produit démo vedette** (`gghhdd`) et l'inventaire de test | F-01/F-02 : seule image hors sujet restante, en catalogue/fiche tant que le produit est actif | 15 min (back-office) | `PHASE6_DATA_SAFETY.md` (identification complète) |
| 2 | **Inventaire réel** (produits, marques, attributs, variantes, ingrédients, photos avec droits) | F-02/F-03 : débloque variantes/promo/avis et la recette authentifiée | 1-3 jours de saisie + shooting | `scripts/import-products-dryrun.mjs` (dry-run testé) + `docs/design/PHOTO_BRIEF.md` |
| 3 | **Compte SasPay sandbox (+ live ensuite)** | F-07/§9 : E2E paiement réel impossible sans identifiants | 1 h (création) + rejeu scénarios | `docs/production/PAYMENT_ACTIVATION_CHECKLIST.md` (9 scénarios) |
| 4 | **Secrets & rotation** : variables Production Vercel, rotation `SUPABASE_SERVICE_ROLE_KEY` | Runbook étapes 1/5 | 30 min | `docs/production/ENV_CHECKLIST.md` |
| 5 | **Juridique** : CGV/confidentialité/livraison/retours/mentions légales validés | §F-12 + runbook | Selon conseil | `docs/production/LEGAL_AND_CONTENT_CHECKLIST.md` (emplacements) |
| 6 | **DNS + autorisation Production** | Étapes 6-7 du runbook | 30 min + propagation | `docs/production/GO_LIVE_RUNBOOK.md` |
| 7 | **Lighthouse officiel** : lancer le workflow CI (Actions, URL Preview) ou pagespeed.web.dev | F-05 : scores de référence | 10 min | `.github/workflows/lighthouse-ci.yml` |
| 8 | **Sandbox Supabase fonctionnel** (corriger DNS Docker ou fournir un projet sandbox) | F-06 : débloque §3.3 (comptes, variantes, INP variante) | 1 h (réseau Docker) | Migrations + seed du dépôt (prêts) |

## 12. Verdict de mise en production — **NO-GO** (conditions ci-dessous)

| Critère | État | Preuve |
|---|---|---|
| Suite complète verte ×3, typecheck, lint, build, audit npm | ✅ | §10 |
| CLS ≤ 0,1 mesuré (médiane de 5) | ✅ | 0,008 ×3 pages |
| Hydratation absente (20+ chargements/page + tests auto) | ✅ | §4/§9 |
| INP médian < 200 ms (interactions mesurables) | ✅ | Filtre 48/96 ms ; tiroir/ajout/menu Phase 4 |
| LCP ≤ 2,5 s lab | ❌ | 3,1–5,4 s médians — cause §G/§6 |
| Score Lighthouse officiel | ❌ | F-05 (workflow livré, lancement opérateur) |
| Hero sans dépendance à une donnée fragile | ✅ | §3.1A (statique + éligibilité stricte) |
| Aucune image hors sujet servie | ❌ | Fiche/catalogue du produit démo toujours actifs (donnée opérateur) |
| Données réelles (inventaire, variantes, avis) | ❌ | F-02/F-03 |
| Sandbox paiement réel validé | ❌ | Identifiants absents (§11.3) |
| Backup + restauration testés | ❌ | Runbook étape 1 (non exécuté) |
| Variables Production + DNS + juridique | ❌ | §11.4-6 |

**Conditions précises pour passer à GO :** (1) produit démo vedette désactivé/remplacé et inventaire réel importé via l'outil livré ; (2) backup production testé + dry-run des migrations additives (dont `featured`) sur sandbox ; (3) variables Production + DNS ; (4) scénarios SasPay sandbox verts puis activation live gardée ; (5) pages légales validées ; (6) Lighthouse CI lancé et scores consignés ; (7) LCP re-mesuré sur Preview chaude avec plan de cache tranché. Aucune de ces conditions n'exige de refonte de code supplémentaire identifiée à ce jour.

## 13. Annexes

- **URLs Preview :** finale `https://ecommerce-boutique-5jti33adn-atemi1.vercel.app` (READY, `9f9c3db`) ; parcours complets 36/36 sur `gk0727h0n` (même code hors CSP) ; intermédiaire `mbnwfy96e` ; échec documenté `8z2sy34r2` (next/font).
- **Captures avant/après :** `phase5-polish-*.png` (avant, hero démo fautif) → `phase5-preview-*.png` + hero ambiance vérifié sur Preview finale (après). Dossier temp de session.
- **Journal des opérations sur les données :** aucune écriture effectuée en Phase 6 (inventaires lecture seule anon ; conteneur Postgres local éphémère créé puis supprimé, migrations appliquées uniquement dans ce conteneur jetable). Aucun fichier `backups/phase6/` requis faute d'opération.
- **Requêtes de restauration :** sans objet (aucune modification) ; la désactivation opérateur du produit démo se fait par le statut `inactive` en back-office (réversible), jamais par suppression.
- **Commits Phase 6 :** `f37c993` (étape 0 + helper éligibilité + migration locale non appliquée), `1ab14ab` (§3.1A), `cf43033` (workflow CI + garde-fou E2E + outil d'import), `8b8dbbf` (tests), `9f9c3db` (CSP Preview), `9cef606` (alignement assertions) + ce rapport.
