# Phase 4 — Baseline avant toute modification (2026-12-13)

**Méthode :** identique Phase 3 — Playwright/Chromium 1243 headless, `next start` local (build §3.4, tête `4c9261c`), mobile milieu de gamme 412×915, CDP CPU 4× + réseau Slow 4G (RTT 150 ms, 1,6 Mb/s ↓), `PerformanceObserver` (LCP/FCP/layout-shift avec sources), **5 mesures par page, médiane + dispersion**. Lab local émulé, pas de données terrain.

## Médianes (5 mesures)

| Page | LCP médian (min–max) | Élément LCP | CLS médian (min–max) |
|---|---|---|---|
| Accueil `/` | **5 144 ms** (4 940–9 196) | `IMG.object-cover…` image produit vedette (Supabase, `?width=384`), alt « Gghhdd » | **0,439** (0,110–0,439) |
| Catalogue `/products` | **7 400 ms** (5 940–11 676) | `IMG.object-cover…` première carte produit (`?width=384`) | **0,326** (0,326–0,337) |
| Fiche `/products/gghhdd` | **6 440 ms** (4 796–7 140) | `IMG.object-cover` image principale (`?width=640`) | **0,299** (0,299–0,299) |

Cibles Phase 4 : CLS ≤ 0,1 (médiane), LCP ≤ 2,5 s si atteignable.

## Shifts (exemple run médian, sources `layout-shift`)

- **Accueil :** FOOTER `bg-atemi-charcoal` à 4 348 ms (0,329) ; `FIGURE.atemi-hero-parallax` + blocs hero à 4 950 ms (0,101) ; header (logo `DIV.flex` + point terracotta `SPAN.mt-1.size-1.5`) à 5 730 ms (0,008).
- **Catalogue :** FOOTER à 5 074 ms (0,318) ; micro-shifts header/prix ~0,008.
- **Fiche :** FOOTER à 4 049 ms (0,291) ; micro-shifts header ~0,008.

Le shift FOOTER est **déterministe** (même valeur à 0,001 près sur 4–5 runs) et survient à ~4–5 s sur les trois pages, au moment où `document.fonts` passe les faces Inter/Fraunces en `loaded` (Inter 400/500/600 + Fraunces chargées ; Inter 700 et Manrope jamais chargées sur ces pages car inutilisées). Le repli pré-police (`system-ui`/`Georgia`) a des métriques différentes (hauteur de ligne notamment) : tout le contenu au-dessus du footer grandit au swap → le footer est poussé. C'est la cause racine n°1 du CLS (à confirmer par la mesure après correctif §4.1).

## Poids et requêtes bloquantes (run médian)

| Page | JS transféré | Images | CSS (`link`) | Requêtes totales |
|---|---|---|---|---|
| Accueil | 201 Ko (13 scripts) | 74 Ko (3 img) | 17,8 Ko | 23 |
| Catalogue | 215 Ko (15 scripts) | 1 Ko (2 img) | 17,8 Ko | 26 |
| Fiche | 208 Ko (14 scripts) | ~0 Ko mesuré* | 17,8 Ko | 24 |

\* `transferSize` nul sur images servies depuis le cache/304 en lab local — à interpréter prudemment.

- **CSS bloquantes :** `/ _next/static/css/…css` (17,8 Ko transférés au total des `link`), + les 2 feuilles Google Fonts (`Inter+Manrope`, `Fraunces`) en `<link rel=stylesheet>` bloquantes.
- **TTFB :** 41 ms (accueil), 844 ms (catalogue, run médian — dispersion forte, Supabase), 50 ms (fiche). DCL : 5,1 s / 5,2 s / 4,2 s en throttlé.
- **Polices réellement chargées :** Inter 400, 500, 600 + Fraunces (variable 500–700). Inter 700 + Manrope (500/600/700) déclarées mais `unloaded` sur ces pages.

## Divers

- Erreur d'hydratation #418 : **non testée en Étape 0** (traitée en §4.2 : 20 chargements/page avec capture console).
- INP : non mesuré en Étape 0 (traitée en §4.4 avec interactions réelles).
- Données brutes : `phase4-baseline.json` (temp de session).
