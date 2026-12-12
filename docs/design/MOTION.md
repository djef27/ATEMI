# Motion — Guide Phase 2 (Atelier)

## Decision technique

**CSS-first, 0 Ko de JavaScript de motion ajouté.** Le paquet `motion`
(ex-Framer Motion) a été évalué : compatible React 18 via `LazyMotion`/`m`,
mais son gain sur les effets ci-dessous est nul une fois les CSS modernes
(scroll-driven animations, View Transitions, keyframes `transform`/`opacity`)
disponibles — pour un coût JS mesurable sur chaque page. Décision inverse
documentée ici-même si un besoin futur (gestures complexes) l'exige.

**View Transitions :** Next.js 15.5.29 + React 18.3.0 installés.
`experimental.viewTransition` de Next 15 attend React 19 ; nous utilisons donc
`document.startViewTransition` en détection de capacité
(`src/components/view-transition-router.tsx`) : navigation interne uniquement,
jamais pour les clics modifiés, téléchargements, ancres locales, liens
externes, ni si `prefers-reduced-motion`. Repli = navigation Next classique,
contenu toujours visible.

**Non retenus :** GSAP et smooth-scroll (Lenis) — aucun gain démontré pour ce
périmètre ; le smooth-scroll dégrade accessibilité et mobiles modestes.

## Inventaire (utilité · durée · déclencheur · mobile · repli reduced-motion · perf)

| # | Animation | Utilité | Duree | Declencheur | Mobile | Reduced-motion | Perf |
|---|---|---|---|---|---|---|---|
| 1 | Transition de page (fondu racine) | Continuité de navigation | 320 ms | Clic lien interne + API supportée | Idem | Désactivée (navigateur natif) | Snapshot navigateur, aucun JS ajouté |
| 2 | Transition partagée carte → fiche (`view-transition-name: product-<slug>`) | Lien visuel produit | 380 ms | Même navigation | Idem, repli fondu | Désactivée | `transform`/`opacity` uniquement |
| 3 | Révélation hero (lignes du titre + fondu texte) | Hiérarchie éditoriale | 700 ms, délai 120/240 ms | Chargement | Idem | Durées ~0 (bloc global) | Keyframes CSS, aucun CLS (hauteurs inchangées) |
| 4 | Parallaxe hero légère | Profondeur douce | timeline scroll | Scroll racine, `@supports (animation-timeline: scroll())` | Actif, déplacement 14 px max | Désactivée (`animation-duration` forcée) | `transform` seul, non supporté = statique |
| 5 | Révélations au scroll (`ScrollReveal` IO + `.atemi-scroll-reveal` view-timeline sur avis/caractéristiques) | Sections lisibles en séquence | 600–700 ms | Entrée dans le viewport | Idem | Transitions ~0, contenu visible | IO existant ; CSS timeline seulement si supportée |
| 6 | Cartes produit : zoom image + seconde vue réelle + révélation aperçu rapide | Aperçu sans quitter la grille | 500–700 ms | Survol **et** `focus-within` (clavier équivalent) | Seconde vue au focus/touch via focus-within ; bouton toujours visible sur petit écran (`sm:opacity-0` seulement) | Transitions ~0, image 1 affichée | Deuxième image = média réel du produit (sinon rien) ; `loading` natif |
| 7 | Entrée grille catalogue en cascade courte | Réorganisation lisible | 450 ms, délai ≤ 11×45 ms | Rendu de la grille | Idem | ~0 | `transform/opacity`, aucune réorganisation |
| 8 | Méga-menu (pop-in + aperçu image de première catégorie réelle) | Orientation | 220 ms | Survol/clic « Boutique » | Menu mobile séparé | ~0 | Image existante de catégorie, jamais inventée |
| 9 | Menu mobile tiroir | Navigation | 260 ms | Bouton menu | Natif du pattern | ~0 | Entrée seulement (pas de sortie différée : focus/scroll-lock inchangés) |
| 10 | Tiroir panier (entrée panneau + fondu fond) | Feedback d'ajout | 260 ms | Bouton panier / ajout | Pleine largeur mobile | ~0 | Entrée seulement ; Échap/focus-trap/scroll-lock inchangés et retestés |
| 11 | Quantité panier (pop du chiffre) | Confirmation du changement | 180 ms | +/- | Idem | ~0 | `span` inline-block, aucun layout |
| 12 | Bouton « Ajouté » (pop + coche, existant) | Feedback conversion | 320 ms ressort léger `linear()` | Ajout au panier | Idem | ~0 (durée forcée) | `transform` seul |
| 13 | Galerie : fondu/échelle du média à chaque changement | Lisibilité du glissement | 280 ms | Miniature / flèches / clavier | Idem | ~0 | Clé React par média, zoom = échelle CSS du conteneur |
| 14 | Sélecteur de variante (pastille teinte `shade_hex`, échelle à la sélection) | Aperçu de teinte | 300 ms | Clic variante | Idem | ~0 | Fond = donnée réelle du produit, jamais inventée |
| 15 | Squelettes catalogue/fiche (`loading.tsx`) | Zéro CLS perçu | — | Navigation lente | Idem | Pulse désactivé (`motion-reduce:animate-none`) | Blocs de hauteur fixe calquées sur la vraie grille |
| 16 | Checkout : retour focus 1er champ en erreur (Phase 1, conservé) | Accessibilité formulaire | — | Validation | Idem | Inchangé | Testé (suite checkout) |

**Explicitement non ajoutés :** marquee défilant et compteurs animés — aucune
information réelle à y porter (compteurs Story = données réelles, non animés).
Aucune boucle infinie nouvelle.

## Garde-fous vérifiés

- `prefers-reduced-motion: reduce` : bloc global existant (`globals.css`)
  force les durées à ~0 ; test automatisé existant
  (`src/lib/__tests__/a11y/reduced-motion.test.ts`) + parcours navigateur.
- JS échoué ou API absente : le contenu est visible par défaut (les animations
  d'entrée sont en `both` mais uniquement là où elles sont appliquées ;
  aucun `opacity: 0` permanent hors révélation IO qui se résout au montage).
- Seuls `transform` et `opacity` sont animés ; pas de `will-change` permanent.
- WebKit : View Transitions/scroll-timeline absents ou partiels selon version
  → replis natifs testés par parcours Playwright WebKit desktop + mobile.
- Conflits interactions : focus-trap tiroirs, Échap, scroll-lock, retour focus
  — retestés navigateur après motion (voir rapport Phase 2).
