# Motion Guide — Phase 3 §3.2 (Atelier, `redesign/beauty-store`)

**Date :** 2026-12-13 · **Base :** inventaire Phase 2 (`docs/design/MOTION.md`, 16 animations) + mesures navigateur Phase 3. Ce guide ne remplace pas MOTION.md : il y ajoute la matrice de support mesurée, les observations de références et l'impact mesuré par animation.

## 1. Décision technique (reconfirmée, chiffrée)

**CSS-first, 0 Ko de JavaScript de motion ajouté.** Mesure §3.1 : pages à 205–215 Ko de JS transféré (lab local, Slow 4G/CPU 4×). Tout paquet d'animation (motion/GSAP/Lenis — de l'ordre de dizaines à centaines de Ko selon l'usage) augmenterait ce poids sans bénéfice démontré pour les effets ci-dessous, tous réalisables en keyframes `transform`/`opacity`, scroll-driven animations natives et View Transitions feature-detected. GSAP/Lenis restent rejetés ; le smooth-scroll dégrade en outre l'accessibilité clavier et les mobiles modestes.

**View Transitions :** Next.js 15.5.29 + React 18.3.0 — `experimental.viewTransition` de Next 15 attend React 19, donc `document.startViewTransition` en détection de capacité (`src/components/view-transition-router.tsx`) : navigation interne uniquement, jamais sur clics modifiés, ancres, externes, ni sous `prefers-reduced-motion`. Repli = navigation Next classique, contenu toujours visible.

## 2. Support navigateur réel — mesuré le 2026-12-13 (Playwright, accueil, `CSS.supports`)

Contexte : Chromium 1243 et WebKit 2359 headless. Attention : `CSS.supports()` valide la syntaxe, pas le comportement complet — les replis restent testés par parcours (Phase 2 §F, §3.4).

| API | Chromium | WebKit (Playwright) | Usage retenu |
|---|---|---|---|
| `document.startViewTransition` | `function` présent | `function` présent | Transitions de page + carte→fiche, toujours sous détection + garde reduced-motion |
| `animation-timeline: view()` | supporté (`CSS.supports` = true) | supporté (`CSS.supports` = true) | Révélations au scroll, sous `@supports` |
| `animation-timeline: scroll()` | supporté | supporté | Parallaxe hero légère (14 px max), sous `@supports` |
| `@starting-style` | règle acceptée | règle acceptée | Non utilisé à ce jour (entrées déjà couvertes par keyframes `both`) |
| `transition-timing-function: linear()` | supporté | supporté | Ressort du bouton « Ajouté » (animation 12) |
| `:has()` | supporté | supporté | Non requis par le motion actuel ; disponible pour futurs états |
| Container queries (`container-type`) | supporté | supporté | Non requis ; les grilles utilisent les breakpoints existants |
| `view-transition-name` | supporté | supporté | Transition partagée carte→fiche (`product-<slug>`) |

## 3. reduced-motion — vérifié automatiquement ET en navigateur

- **Automatique :** test existant `src/lib/__tests__/a11y/reduced-motion.test.ts` (cité dans MOTION.md) + bloc global `globals.css` forçant les durées à ~0.
- **Navigateur (mesuré §3.2) :** émulation `reducedMotion: 'reduce'` sur Chromium **et** WebKit → `matchMedia('(prefers-reduced-motion: reduce)').matches = true` et durées calculées forcées à ~0 (`transition-duration: 1e-05s` sur le H1 en Chromium, `0.00001s` en WebKit, contre `0s` résiduelles sans préférence — les animations d'entrée du hero étant déjà terminées au moment de la mesure, la preuve repose sur la transition forcée à ~0).
- Le routeur View Transitions refuse explicitement de démarrer une transition sous reduced-motion.

## 4. Inventaire des animations (13 exigées — 16 livrées)

Source détaillée (utilité · durée · déclencheur · mobile · repli · perf) : `docs/design/MOTION.md` lignes 25–42. Récapitulatif avec impact mesuré :

| # | Animation | Durée | Impact mesuré / coût |
|---|---|---|---|
| 1 | Transition de page (fondu racine) | 320 ms | Snapshot navigateur, 0 JS ajouté |
| 2 | Transition partagée carte → fiche | 380 ms | `transform`/`opacity` uniquement |
| 3 | Révélation hero (titre + texte) | 700 ms (+120/240 ms) | Keyframes CSS ; aucun CLS propre (hauteurs inchangées) |
| 4 | Parallaxe hero légère | timeline scroll | `transform` seul, ≤14 px, inactif si non supporté |
| 5 | Révélations au scroll (IO + view-timeline) | 600–700 ms | IO existant ; contenu visible par défaut si JS/API absents |
| 6 | Cartes produit : zoom + 2ᵉ vue + aperçu rapide | 500–700 ms | 2ᵉ image = média réel du produit uniquement |
| 7 | Entrée grille catalogue en cascade | 450 ms (≤11×45 ms) | `transform`/`opacity`, aucune réorganisation |
| 8 | Méga-menu pop-in | 220 ms | Image de catégorie réelle uniquement |
| 9 | Menu mobile tiroir | 260 ms | Entrée seulement (focus/scroll-lock inchangés) |
| 10 | Tiroir panier (panneau + fond) | 260 ms | Entrée seulement ; Échap/focus-trap retestés |
| 11 | Pop du chiffre quantité panier | 180 ms | Inline-block, aucun layout |
| 12 | Bouton « Ajouté » pop + coche | 320 ms (`linear()`) | `transform` seul |
| 13 | Galerie : fondu/échelle au changement de média | 280 ms | Clé React par média |
| 14 | Sélecteur de variante (pastille teinte) | 300 ms | Teinte = donnée produit réelle (`shade_hex`) |
| 15 | Squelettes catalogue/fiche (`loading.tsx`) | — | Pulse désactivé en reduced-motion ; hauteurs calquées sur la vraie grille |
| 16 | Retour focus 1er champ en erreur (checkout, conservé) | — | Testé par la suite checkout |

**Exclus volontairement (MOTION.md l.44–46) :** marquee défilant et compteurs animés — aucune information réelle à y porter. Aucune boucle infinie nouvelle. Seuls `transform` et `opacity` sont animés ; pas de `will-change` permanent.

**Impact performance global mesuré (§3.1) :** le motion CSS-first n'ajoute aucun octet de JS ; les pages mesurent 205–215 Ko de JS transféré, identique entre accueil (motion riche), catalogue et fiche. Le CLS mesuré (0,16–0,44) n'est **pas** attribuable aux transforms (non-layout) : la source dominante mesurée est un déplacement du footer corrélé au chargement des polices (voir `BEAUTY_REDESIGN_PHASE3_PERFORMANCE.md`) — problème ouvert, hors périmètre motion.

## 5. Observations de références (≥ 8 sites — passe du 2026-12-13, fetch texte)

Limite honnête : ces observations sont **structurelles** (fetch texte des pages d'accueil), pas des captures vidéo de transitions. Aucune observation inventée.

| Site | Statut d'accès | Patterns observés pertinents pour le motion |
|---|---|---|
| Awwwards | Accessible | Galeries animées, collections « CSS animations / GSAP / Framer » mises en avant ; scroll horizontal détecté sur la galerie (passe précédente) |
| Glossier | Accessible | Header fin + catégories, promo en slideshow avec contrôles Play/Pause explicites, barreau promo rotatif, panier (« Bag ») |
| OUAI | Accessible | Tiroir panier latéral avec jauge livraison (« You are $0 away from FREE shipping »), mega-menu par catégorie, rails « Best sellers » |
| Rhode | Accessible | Navigation Shop/About/Futures minimale, rails produits éditoriaux, badges (« only at rhode », « New ») |
| Fenty Beauty | Accessible | Méga-menu multi-colonnes, rails « Handpicked for you », badges prix barré/notes étoiles sur cartes |
| Rare Beauty | Accessible | Panier coulissant (« Toggle Cart / Close Bag »), recherche en overlay, rails bestsellers avec ajout rapide |
| Huda Beauty | Accessible | Page d'accueil e-commerce complète (structure récupérée, contenu tronqué par la limite d'affichage) |
| Fold by Fold | Accessible (passe précédente, `BEAUTY_REDESIGN_DIRECTIONS.md`) | Bibliothèque de sections : homepage, PDP, PLP, cart drawer, featured products, badges |
| Aesop | **403** (aussi bloqué en passe précédente : Cloudflare/timeout) | Aucune observation — ne rien inventer |

**Enseignement retenu :** les patterns motion dominants du e-commerce beauté restent sobres — tiroirs panier, méga-menus, rails défilants, badges, slideshow promo contrôlé — aucun effet qui exigerait GSAP/Lenis sur notre périmètre. Notre inventaire couvre ces patterns en CSS natif.

## 6. Écart restant

Les transitions elles-mêmes n'ont pas été capturées en vidéo sur les sites de référence (fetch texte uniquement) : l'exigence « capturer les transitions » n'est satisfaite que structurellement. Le support mesuré ci-dessus (§2) et les parcours navigateur Phase 2/§3.4 restent la preuve fonctionnelle côté Atémi.
