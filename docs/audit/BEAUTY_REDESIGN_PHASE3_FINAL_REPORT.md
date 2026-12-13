# Rapport final — Phase 3 (mesures, motion, données, WebKit, BUNTO°, Preview)

**Branche :** `redesign/beauty-store` · **Commits Phase 3 :** `2ef9544` (Étape 0), `4144330` (§3.1), `fcb907f` (§3.2), `4a7478e` (§3.3), `66d7be8` (§3.5), `ca2e444` (§3.6), `e9db59c` (§3.7, poussé) + commits docs de clôture.
**Preview testée :** https://ecommerce-boutique-25i26ljtp-atemi1.vercel.app (READY, commit `e9db59c`).

## A. Travail réalisé

- **Étape 0** — Tableau « Engagements vs Preuves » (`BEAUTY_REDESIGN_PHASE3_CLAIMS_VS_EVIDENCE.md`, 12 lignes, statuts mis à jour en fin de phase).
- **§3.1 Performance** — Mesures réelles Playwright/Chromium + CDP (CPU 4×, Slow 4G) sur accueil/catalogue/fiche, mobile 412×915 + desktop ; diagnostic CLS par sources ; 3 tentatives Lighthouse documentées.
- **§3.2 Motion** — Support navigateur mesuré (Chromium + WebKit), reduced-motion vérifié en navigateur, 8 sites de référence observés, `docs/design/MOTION_GUIDE.md` livré. Aucun code motion ajouté (CSS-first Phase 2 confirmée).
- **§3.3 Données cosmétiques** — UI variantes back-office (`VariantManager`) montée en vendeur + admin sur les API existantes ; écarts documentés (pas de DELETE UI, pas de modération d'avis UI).
- **§3.4 WebKit + stabilité** — Rejeu local Chromium/WebKit desktop+mobile (28/28 OK) ; suite Jest complète ×3 consécutive (137/848 ×3 PASS) ; build rejoué PASS.
- **§3.5 Images** — Charte `docs/design/PHOTO_BRAND.md` (ratios, fonds pierre, lumière, recadrages, nommage, formats AVIF/WebP via `next/image`, lazy/priority, placeholder) ; licences déjà documentées inchangées.
- **§3.6 SasPay** — Suite mocks rejouée : 5 suites / 34 tests PASS (tous scénarios de la ligne 10).
- **§3.7 BUNTO°** — Mesures rendues (rects, computed styles, captures desktop+phone) : 9 PASS / 2 PARTIAL / 0 FAIL sur 11 items mesurés.
- **§3.8 Preview** — Push sans force-push, nouvelle Preview Vercel, tests Playwright Chromium+WebKit desktop+mobile sur la Preview elle-même.

## B. Tableau claims-vs-evidence final

Voir le tableau en fin de `BEAUTY_REDESIGN_PHASE3_CLAIMS_VS_EVIDENCE.md` (section « Mise à jour fin de Phase 3 ») : **6 FAIT** (lignes 1, 2, 4, 8, 10, 11), **5 PARTIEL** (3, 5, 6, 7, 9), **1 NON FAIT** (12, production interdite sans autorisation).

## C. Motion (inventaire + mesures)

16 animations Phase 2 confirmées (§3.2 du guide) ; support mesuré : View Transitions, `animation-timeline: view()/scroll()`, `linear()`, `:has()`, container queries présents en Chromium et WebKit Playwright (`CSS.supports` — comportement couvert par les replis testés en parcours) ; reduced-motion : durées forcées ~0 mesurées en navigateur émulé sur les deux moteurs + test automatisé existant. Impact : 0 Ko JS ajouté ; JS/page mesuré 205–215 Ko transférés (identique accueil/catalogue/fiche). Observations références : patterns sobres (tiroirs, méga-menus, rails) ne justifient ni GSAP ni Lenis.

## D. Données et migrations

État local/sandbox uniquement : modèle cosmétique additif Phase 2 + seed DEMO + UI variantes §3.3 ; **aucune migration distante appliquée**, aucune donnée réelle ; plan production non exécuté inchangé (`docs/design/PRODUCTION_MIGRATION_PLAN.md`). Écarts UI honnêtes : suppression de variante (pas de route DELETE), modération d'avis, attribution d'attributs — non implémentés.

## E. Problèmes détectés

1. **CLS élevé mesuré (0,16–0,44)** sur accueil/catalogue/fiche, shift dominant = footer à 5–15 s, corrélé au chargement des polices web (`display=swap`).
2. **LCP mobile throttlé 6,3–9,2 s** (image hero/produit), desktop 2,7–4,5 s.
3. **Lighthouse inutilisable dans cet environnement** (NO_FCP puis NO_NAVSTART malgré `--headless=new`, chemins 8.3, TEMP sans espaces, 127.0.0.1).
4. **Erreur console React #418 (hydratation)** intermittente sur la Preview (3/4 configurations au 1er passage, 0 au rejeu et au diagnostic).
5. **Checklist BUNTO° 53 lignes introuvable** dans les fichiers (recherchée dans `C:/dev/bunto-hero/` et le dépôt).
6. Transitions des sites de référence non capturables en vidéo par fetch texte ; Aesop en 403.

## F. Problèmes résolus (correction + vérification)

| Problème | Correction | Vérification |
|---|---|---|
| Timeouts WebKit desktop des parcours (Phase 2 §E.4) | Rejeu avec timeouts de navigation longs (120 s) et navigation explicite | 28/28 OK local (Chromium+WebKit, desktop+mobile), aucune erreur page |
| Stabilité des tests non prouvée sur 3 runs | 3 runs Jest complets consécutifs (§3.4) | 137/848 PASS ×3 (exits 0, log horodaté) |
| Aucune UI variantes malgré l'API | Composant `VariantManager` (liste + création) monté vendeur/admin | typecheck + eslint PASS ; build PASS (routes présentes) |
| BUNTO° 8 lignes sans mesure rendue | Campagne de mesures rendues desktop+phone (§3.7) | 9 PASS / 2 PARTIAL / 0 FAIL sur 11 items mesurés, captures archivées |
| Preview jamais testée elle-même | Tests Playwright sur la Preview (§3.8) | 20/24 puis rejeu tiroir corrigé 4/4 OK (sélecteur `button[aria-label*=Panier]`) |
| SasPay ligne 10 non rejouée en Phase 3 | Rejeu ciblé mocks | 5 suites / 34 tests PASS |

## G. Non résolus (cause, blocage, intervention requise)

1. **Correctif CLS polices** — cause probable (swap `display=swap`) non prouvée à 100 % (sonde MutationObserver inopérante) ; intervention : polices auto-hébergées ou `@font-face` de repli `size-adjust`, puis re-mesure.
2. **INP non mesuré** — l'observateur `event` headless ne produit pas d'entrées ici ; intervention : trace DevTools ou instrumentation d'interaction dédiée.
3. **Lighthouse** — échec d'enregistrement de trace propre à l'environnement (Chromium Playwright fonctionne, chrome-launcher échoue) ; intervention : machine/CI sans les contraintes locales actuelles.
4. **E2E sandbox réel SasPay** — bloqué : compte marchand + clés sandbox + webhooks + Supabase sandbox isolé (action utilisateur).
5. **Données cosmétiques réelles + migration distante** — bloqués : inventaire réel absent ; autorisation écrite requise pour toute application distante.
6. **BUNTO° liste 53 lignes** — document source perdu ; les 2 PARTIAL restants (Échap non concluant, trajectoire Bézier non échantillonnée) demandent une mesure dédiée si la liste est retrouvée.
7. **Hydratation #418 sur Preview** — intermittente, non reproduite au rejeu ; à surveiller (possible mismatch HTML serveur/client lié aux données).

## H. Tests et mesures réels

- Jest complet ×3 : **137 suites / 848 tests PASS ×3** (runs consécutifs, 405 s / 241 s / 285 s).
- SasPay mocks ciblés : **5 suites / 34 tests PASS**.
- Typecheck PASS · ESLint (fichiers touchés) PASS · Build production PASS (88 pages ; First Load JS accueil 115 Ko).
- Parcours locaux : **28/28 OK** (Chromium + WebKit, desktop + mobile : accueil, catalogue, navigation produit, tiroir panier + Échap, checkout, login ; 0 h-scroll, 0 image cassée sur l'écran final).
- Parcours Preview : **20/24 OK** au 1er passage + **tiroir 4/4 OK** au rejeu (échec initial = sélecteur du script, pas l'application).
- Performance (lab local) : LCP mobile throttlé 6,3–9,2 s / CLS 0,30–0,44 ; LCP desktop 2,7–4,5 s / CLS 0,16–0,33 ; JS ~205–215 Ko/page ; INP non mesuré ; Lighthouse non obtenu (voir E.3).
- BUNTO° rendu : voir §C/§3.7 (9 PASS / 2 PARTIAL / 0 FAIL sur 11 items mesurés).

## I. Sécurité et non-régression

Aucune régression métier détectée : suite complète verte ×3, build PASS, parcours clés verts en local et sur Preview. Aucune table/colonne/RPC/trigger/policy supprimée ; aucune migration distante ; aucun paiement réel, e-mail réel, secret lu/modifié, DNS ou renommage. Le seul ajout fonctionnel (§3.3) réutilise les routes API existantes (auth + propriété + rate-limit inchangés). Fichiers untracked pré-existants intacts.

## J. URL Preview + captures

- **Preview testée :** https://ecommerce-boutique-25i26ljtp-atemi1.vercel.app (READY, commit `e9db59c`, répond 200 sans blocage SSO constaté).
- Captures Preview : `phase3-preview-{chromium,webkit}-{desktop,mobile}-{home,product}.png` (temp de session) ; captures BUNTO° : `phase3-bunto-{desktop,phone}-{initial,product,fly}.png`.

## K. Actions obligatoires de l'utilisateur

1. **CLS/polices** : arbitrer auto-hébergement des polices ou `@font-face size-adjust`, puis re-mesure §3.1.
2. **SasPay réel** : compte marchand sandbox, clés, enregistrement webhooks/retours, Supabase sandbox isolé — puis E2E réel.
3. **Données cosmétiques réelles** : inventaire, marques, attributs, variantes, ingrédients vérifiés, photos produits droits libérés (brief `PHOTO_BRIEF.md`).
4. **Migration distante** : autorisation écrite + backup avant application du plan (`PRODUCTION_MIGRATION_PLAN.md`).
5. **UI back-office restantes** (optionnel) : suppression de variantes (route DELETE à créer), modération d'avis admin, attribution d'attributs.
6. **BUNTO°** : fournir/retrouver la checklist 53 lignes si un re-comptage officiel est requis.
7. **Production** : DNS, secrets, activation paiement réel et juridique restent sur autorisation séparée.

## L. État réel

- **Terminé et vérifié (Phase 3) :** tableau claims-vs-evidence tenu à jour ; mesures de performance réelles (Playwright/CDP) avec échecs Lighthouse documentés ; guide motion avec support mesuré ; UI variantes back-office ; WebKit desktop revalidé (28/28) ; Jest ×3 vert ; SasPay mocks 34/34 ; mesures rendues BUNTO° ; Preview poussée et testée en Playwright sur les deux moteurs.
- **Partiel :** performance (INP manquant, CLS ouvert, Lighthouse indisponible), observations de références sans capture vidéo des transitions, conformité BUNTO° re-mesurée sur 11 items seulement (liste 53 perdue).
- **Bloqué / non fait :** données cosmétiques réelles, migration distante, E2E SasPay réel, production — tous soumis à autorisation/données externes, aucun contournement effectué.

**Conclusion honnête :** la Phase 3 a transformé les zones grises de la Phase 2 en mesures ou en échecs documentés, sans jamais présenter un chiffre non mesuré comme un fait. Elle ne rend pas le projet « production ready » : le CLS des polices, l'absence de Lighthouse/INP, les données réelles et l sandbox SasPay réel restent les chantiers ouverts, listés ci-dessus sans arrondi.
