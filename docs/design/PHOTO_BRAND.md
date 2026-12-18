# Photo Brand — Charte photographique Atémi (Phase 3 §3.5)

**Date :** 2026-12-13 · **Complète :** `PHOTO_BRIEF.md` (plans de prise de vue par catégorie, livrables par produit) et `IMAGE_LICENSES.md` (licences des visuels actuels). Ce document fixe les règles de marque appliquées au dépôt ; le brief de production reste la référence pour les shootings.

## 1. Visuels ambiance actuels (appliqués, licences vérifiées)

4 photos Pexels converties en WebP local (`public/images/ambiance/`, originaux et auteurs dans `IMAGE_LICENSES.md`, vérifié le 2026-12-12) : `hero-ritual` (hero, repli quand aucun produit vedette réel), `story-ritual` (section éditoriale), `cheveux` (carte catégorie `perruques`), `soins` (carte catégorie `beaute`). Règle absolue : **jamais présentées comme un produit, un emballage ou une teinte réelle** ; jamais recadrées pour impliquer un produit précis. Deux textures supplémentaires sont réservées dans le registre de licences mais non téléchargées.

## 2. Ratios et placements (CLS nul pour les images)

| Placement | Ratio réservé | Mécanisme |
|---|---|---|
| Hero accueil | 4:5 | Conteneur `aspect-[4/5]` + `next/image fill` + fond `bg-atemi-sand` en attente (placeholder) |
| Cartes catalogue / nouveautés | 4:5 | `ProductImage` en `fill` dans conteneur d'aspect fixe |
| Fiche produit (galerie) | 4:5 | Cadre média à hauteur fixe, vignettes |
| Cartes catégories | 3:4 | `aspect-[3/4]` (cf. PHOTO_BRIEF) |
| Éditorial / Story | 3:2 | Section dédiée, image en fond/conteneur fixe |

Aucune image de produit n'est inventée : sans photo réelle, le repli est le visuel d'ambiance neutre ou le placeholder générique SVG existant, jamais une photo d'un autre produit.

## 3. Fonds, lumière, recadrage (rappel normatif du brief)

- **Fond pierre chaude** `#EFEAE4` ou blanc chaud `#FAF8F5`, uniforme, sans accessoires ni texte sur l'image produit.
- **Lumière diffuse latérale 45°**, aucun flash direct, ombre portée douce et courte, balance des blancs manuelle 5500 K, aucune retouche modifiant la teinte réelle.
- **Recadrage :** produit entier, marge ≥ 8 %, extrémités jamais coupées (dentelle, bouchon, pointes visibles).

## 4. Nommage des fichiers

ASCII sans accents : `<slug-produit>-<vue>.jpg` avec vues `face`, `dos`, `detail`, `texture`, `teinte`, `portee` (ex. `perruque-lisse-40-fond.jpg`). Les visuels d'ambiance portent un nom de fonction (`hero-ritual`, `story-ritual`), jamais un nom de produit.

## 5. Formats livrés en production

- Originaux JPEG haute qualité (≥ 3000 px grand côté) fournis par le vendeur/photographe ; la compression est faite par la plateforme.
- `next/image` avec `images.formats: ['image/avif', 'image/webp']` (`next.config.mjs`) : négociation AVIF/WebP selon le navigateur pour les images optimisées localement ; les images Supabase Storage sont servies par leur CDN.
- `srcset` généré depuis `sizes` (ex. hero : `(max-width: 1024px) 92vw, 44vw`) ; chargement paresseux par défaut sous la ligne de flottaison, `priority` réservé au hero (LCP).
- Placeholder visuel : fond `bg-atemi-sand` derrière `fill`, aucune hauteur dépendante du chargement → pas de CLS imputable aux images.

## 6. Limite honnête (CLS global)

Le CLS **global** mesuré en §3.1 (0,16–0,44) n'est pas imputable aux images d'ambiance (ratios réservés ci-dessus) : la source dominante mesurée est un déplacement du footer corrélé au chargement des polices web (`display=swap`). L'objectif « zéro CLS » est donc tenu pour les images, mais pas encore pour la page complète — correctif polices inscrit comme problème ouvert prioritaire du rapport final.

## 7. Droits

Licence Pexels pour l'ambiance actuelle (usage libre, pas d'attribution requise, restrictions : pas d'endossement impliqué, pas de revente brute, pas de marque déposée) — détail par image dans `IMAGE_LICENSES.md`. Toute photo de produit réelle exige la confirmation écrite de droits du brief §Livrables avant publication.
