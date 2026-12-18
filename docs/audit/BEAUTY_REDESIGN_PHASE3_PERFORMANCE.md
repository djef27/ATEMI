# Phase 3 §3.1 — Mesures de performance réelles (2026-12-13)

**Méthode :** Playwright/Chromium (`chromium-1243`), serveur local `next start` (build `o-Fl1WdX9af-CWxnOBUMZ`, branche `redesign/beauty-store` @ `2ef9544`), observateurs `PerformanceObserver` injectés (`largest-contentful-paint`, `paint`, `layout-shift`, `event`), throttling CDP : CPU 4× (`Emulation.setCPUThrottlingRate`) + réseau « Slow 4G » Lighthouse (RTT 150 ms, 1,6 Mb/s ↓ / 750 Kb/s ↑). Viewport mobile milieu de gamme 412×915 et desktop 1280×800. Mesures **lab locales** (les conditions réseau/CPU sont simulées) — pas de données terrain.

## Chiffres mesurés (script `phase3-perf-webvitals.js`, sortie JSON archivée dans le dossier temp de session)

| Page | Contexte | FCP | LCP | CLS (shifts) | TTFB | DOMContentLoaded | Load | JS transféré | Total transféré |
|---|---|---|---|---|---|---|---|---|---|
| `/` | Mobile throttlé CPU 4× / Slow 4G | 2 928 ms | **9 048 ms** (élément `IMG.object-cover` — image hero) | **0,439** (3) | 106 ms | 2 731 ms | 5 976 ms | 205 Ko | 302 Ko |
| `/products` | Mobile throttlé | 2 680 ms | **9 228 ms** (`IMG.object-cover`) | **0,326** (3) | 547 ms | 4 245 ms | 12 366 ms | 212 Ko | 249 Ko |
| `/products/gghhdd` | Mobile throttlé | 2 520 ms | 6 344 ms (`IMG.object-cover`) | **0,299** (3) | 134 ms | 2 551 ms | 7 603 ms | 208 Ko | 241 Ko |
| `/` | Desktop non throttlé | 1 104 ms | 3 468 ms (`IMG.object-cover`) | **0,335** (3) | 31 ms | 1 231 ms | 3 758 ms | 208 Ko | 312 Ko |
| `/products` | Desktop non throttlé | 3 356 ms | 4 544 ms (`P.mt-4`) | **0,184** (4) | 1 549 ms | 4 272 ms | 5 483 ms | 215 Ko | 305 Ko |
| `/products/gghhdd` | Desktop non throttlé | 2 016 ms | 2 736 ms (`IMG.object-cover`) | **0,159** (4) | 42 ms | 2 750 ms | 3 288 ms | 208 Ko | 251 Ko |

- **INP : non mesuré.** L'observateur `event` n'a produit aucune entrée dans ce contexte headless (0 entrée malgré scrolls synthétiques) — aucune valeur INP n'est donc affirmée.
- **Poids JS :** ~205–215 Ko transférés par page (26–45 ressources). Aucune mesure « avant motion » n'existe (Phase 1 n'a pas publié de poids JS) : la comparaison avant/après motion demandée ne peut pas être chiffrée sans inventer une baseline — elle est déclarée **indisponible**, pas estimée.

## Défaut réel détecté : CLS élevé (0,16–0,44)

Diagnostic par sources de shifts (`phase3-cls-sources.js`) : le shift dominant est un déplacement du **FOOTER** (`FOOTER.relative.overflow-hidden`, valeur 0,16–0,33 en un seul shift) entre ~5 s et ~15 s après navigation, suivi de micro-shifts dans le header/nav. Une sonde temporelle (`phase3-cls-timeline.js`) montre la hauteur du document passer de 1 199 px à 8 296 px pendant que `document.fonts` passe de `loading` à `loaded` (polices Google Fonts en `display=swap`, `src/app/layout.tsx` lignes 53–67 : Inter, Manrope, Fraunces). Les images hero/produit réservent déjà leur ratio (`next/image fill` dans des conteneurs `aspect-[…]`, ex. `HeroSection.tsx` ligne 59).

Conclusion honnête : corrélation forte avec le swap de polices (repli `system-ui`/`Georgia` de métriques différentes), mais une sonde MutationObserver n'a rien capturé (0 mutation — méthode inopérante dans ce contexte) : la cause exacte n'est pas prouvée à 100 %. Le correctif (polices auto-hébergées ou `@font-face` de repli avec `size-adjust`) n'a **pas** été appliqué dans §3.1 (mesure seulement) ; il est inscrit au rapport final comme problème ouvert prioritaire, car il contredit l'objectif « zéro CLS » de §3.5.

## Lighthouse : tentatives documentées (toutes en échec dans cet environnement)

Outil : Lighthouse CLI 13.8.0 (`npx -y lighthouse@13.8.0`), Chrome Playwright `chromium-1243`, flags `--headless=new --no-sandbox --disable-gpu`.

1. **Phase 2** : échec `NO_FCP` (« page did not paint any content »).
2. **Phase 3 (localhost)** : accueil `NO_FCP` ; catalogue `NO_NAVSTART` (trace non enregistrable) — les catégories partielles du rapport tronqué (accessibilité 94 / bonnes pratiques 100 / SEO 92) sont **irrecevables** car le run a échoué et le score de performance est `null`.
3. **Phase 3 (127.0.0.1)** : le navigateur démarre et navigue, mais l'enregistrement de trace échoue systématiquement (`NO_NAVSTART` sur tous les audits liés à la trace) ; `clearDataForOrigin` expire aussi.
4. Premier essai Phase 3 : échec de lancement Chrome (« waiting for dynamic debugging port ») lié aux chemins profil avec espaces — corrigé par chemin 8.3 + `TMP` sans espaces, sans lever le `NO_NAVSTART`.

**Référence Phase 1 (seule mesure Lighthouse valide à ce jour) :** accueil 100 accessibilité / 100 bonnes pratiques / 100 SEO (`BEAUTY_REDESIGN_PHASE1_AUDIT.md` §11) — la catégorie Performance n'y est pas citée. Aucun score Lighthouse ne peut donc être attribué à la Phase 2 ou à la Phase 3.

## Verdict §3.1

- [x] Chiffres réels obtenus via Playwright/Chromium + CDP (LCP, CLS, FCP, TTFB, poids JS) sur accueil, catalogue et fiche produit, mobile throttlé + desktop.
- [x] Chaque tentative Lighthouse documentée avec l'erreur exacte.
- [ ] INP : non mesuré (limite de l'observateur en headless) — à reprendre via trace DevTools ou interaction instrumentée.
- [ ] Correctif CLS (polices) : problème ouvert, cause probable identifiée mais non prouvée à 100 %.
