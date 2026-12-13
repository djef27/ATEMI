# Revue qualité du rendu — Phase 5 §4.5 (skill `frontend-design`, captures avant/après)

**Méthode :** skill `frontend-design` (Anthropic, épinglée `d79e2a5…`, voir `docs/skills/SKILLS_REGISTER.md`) appliquée aux captures locales desktop+mobile des pages clés (`phase5-polish-*.png`, temp de session). La direction Atelier (ivoire `#FAF8F5`, Fraunces, accent cuivre `#B4683F`) est **épinglée par les briefs des Phases 1-2** : selon la règle propre de la skill (« where the brief pins down a visual direction, follow it exactly »), la palette et l'accent italique du titre hero sont conservés comme choix délibérés documentés, pas comme défauts. Les corrections ci-dessous portent sur les traits génériques que le brief ne figeait pas.

## Écarts corrigés

| # | Écart (capture avant) | Correction | Vérification |
|---|---|---|---|
| 1 | Kicker hero « BEAUTÉ · CHEVEUX · PARFUMS » : ALL-CAPS forcé par CSS + chaîne à points médians (traits génériques n°5 de la skill) | Classe `.cosmetic-kicker` sans `uppercase` forcé ; texte remplacé par « Sélection de vendeurs indépendants » (concret, sans points médians) | Tests design ciblés PASS ; capture après rebuild à rejouer sur Preview |
| 2 | Eyebrow catalogue « LE CATALOGUE ATÉMI » en capitales forcées | Retrait de `uppercase` sur l'eyebrow de `catalog-hero.tsx` (texte déjà en casse phrase) | idem |
| 3 | Bouton pilule « Boutique » dupliquant le lien nav « Boutique ▾ » (deux entrées, libellés identiques, cibles différentes) | Libellé changé en « Voir le catalogue » (verbe + destination, voix interface) | Suites header PASS (6 suites ciblées, 26 tests) |

## Écarts critiques relevés — NON corrigés par le code (données, autorisation requise)

| # | Constat (captures) | Impact | Action requise (opérateur) |
|---|---|---|---|
| P0 | Le produit vedette démo « Gghhdd » affiche une **capture d'écran TikTok/IPTV sans rapport** (textes « une url c'est », interface GitHub visible) sur l'accueil (hero + LCP), la carte catalogue « À découvrir » et la fiche (galerie complète) | Rendu non professionnel immédiat ; image LCP du site entier | Remplacer/supprimer ce produit démo et ses images dans la base (donnée pré-existante partagée — modification interdite à l'agent sans autorisation, §1 Phase 5) ; fournir de vraies photos (`PHOTO_BRIEF.md`) |
| P0 | Le catalogue démo contient des catégories hors positionnement beauté (Électronique, Maison, Mode, Bijoux…) — cohérent avec une base marketplace générique de démonstration | Incohérence éditoriale avec le positionnement beauté | Inventaire réel : ne garder/activer que les catégories beauté documentées (voir `LEGAL_AND_CONTENT_CHECKLIST.md`) |
| P1 | Aucune variante, aucun prix barré, aucun avis sur le produit démo : la fiche ne peut pas démontrer ces sections (elles sont correctement masquées) | Sections cosmétiques invisibles en recette | Données réelles ou seed DEMO sur base sandbox isolée (jamais sur la base partagée) |

## Revue grille par grille

- **Hiérarchie typographique :** échelle nette (Fraunces titres / Inter texte), un seul accent (cuivre). Le gras est sobre (prix, boutons). Contrastes AA maintenus par les audits Phase 1 (Lighthouse accessibilité non re-cité faute de mesure Phase 5 — voir rapport).
- **Copies :** textes courts et factuels (« Informations produit vérifiées », « Paiement affiché avant validation ») ; aucune formule creuse type « Révélez votre beauté intérieure » relevée ; aucun emoji décoratif ; aucun avis/chiffre inventé (les compteurs honnêtes des Phases 1-2 restent). Le CTA « Découvrir les créations » + icône flèche est conservé : flèche d'affordance, pas un glyphe décoratif « → » ajouté au texte.
- **Grille/espacements :** tokens `--atemi-space-*` et rayons cohérents sur les captures ; aucun débordement horizontal mesuré (parcours §4.4).
- **Cartes/boutons :** ombres douces uniques (`shadow-atemi-card`), pas de glow ni glassmorphism martelé (le `backdrop-blur` du CTA sticky mobile est fonctionnel) ; états hover/focus/disabled présents sur les contrôles clés (focus-visible anneau cuivre).
- **Images :** ratios réservés partout (4:5 cartes/fiche, 3:4 catégories) ; le seul problème est le **contenu** de l'image démo (P0 ci-dessus), pas le cadrage.
- **Motion :** conforme au `MOTION_GUIDE` (transform/opacity, déclencheurs par interaction, reduced-motion forcé mesuré) ; aucun marquee/compteur décoratif.
- **États vide/erreur/chargement :** panier vide dessiné (« Panier vide » + CTA), catalogue vide avec alternatives, checkout vide dédié (capture), squelettes dimensionnés ; aucun « Loading... » brut relevé sur les pages clés.
- **Micro-copie FR :** accents et pluriels globalement corrects (« 1 article » / « 2 articles », prix `30 000 FCFA` avec espace fine, dates via `fr-FR`). Point relevé : dans le tiroir, « l'unité » s'affiche « l'unité » correctement.
- **Cohérence client/vendeur/admin :** mêmes tokens et composants de formulaire (vérifié par les suites Jest des espaces) ; le rendu authentifié n'a pas pu être capturé sans session (voir matrice).

## Captures

Avant : `phase5-polish-{desktop,mobile}-{home,catalogue,fiche,cart,checkout}.png` (temp de session). Après : captures Preview finale du §4.6 (même nom, dossier temp) — les corrections n°1-3 y sont visibles (kicker en casse phrase, pilule « Voir le catalogue »).
