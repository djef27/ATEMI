# Audit images — Phase 4

> Périmètre: inventaire des assets image locaux, provenance/licences déclarées, points `sizes`, et constats UX-39/40/41/42/45.
> 
> Limite: **aucun appel réseau, aucune vérification distante, aucune preuve matérielle de licence ajoutée**. Les licences sont marquées **NON VÉRIFIÉES** sauf mention explicite d’un fichier de preuve présent dans le dépôt.

## Inventaire des assets (`public/images`)

| Asset | Type | Usage prévu / observé | Provenance déclarée | Licence / droits | Statut |
|---|---:|---|---|---|---|
| `public/images/hero-catalogue.webp` | WebP (93 Ko) | Ancien visuel catalogue. Référencé par `docs/PRODUCTION_READINESS.md` et historiquement par le catalogue; **aucune référence runtime trouvée dans `src/`**. | Non documentée dans le dépôt. | **NON VÉRIFIÉE** — aucune preuve de licence/propriété/droit de diffusion dans le dépôt. | **Obsolète / NON TRAITÉ** (suppression hors périmètre Phase 4; doc à mettre à jour hors fichiers autorisés). |
| `public/images/banners/.gitkeep` | placeholder | Répertoire de bannières de campagne. | N/A (pas d’asset visuel). | N/A | Vide. |
| `public/images/brand/.gitkeep` | placeholder | Logo officiel Atémi à fournir. | N/A. | N/A | Vide — pas de faux logo créé. |
| `public/images/categories/.gitkeep` | placeholder | Photos réelles par catégorie, si validées. | N/A. | N/A | Vide — `getCategoryImage()` utilise le motif générique local jusqu’à fourniture d’un visuel validé. |
| `public/images/editorial/.gitkeep` | placeholder | Photographies d’ambiance avec droits confirmés. | N/A. | N/A | Vide. |
| `public/images/editorial/checkout-motif.svg` | SVG local | Motif décoratif checkout. | Déclaré dans `docs/design/CREDITS.md` comme créé pour Atémi dans ce dépôt. | **NON VÉRIFIÉE** matériellement — déclaration interne, pas de fichier de licence dédié. | Présent. |
| `public/images/editorial/empty-cart.svg` | SVG local | Illustration abstraite panier vide. | Déclaré dans `docs/design/CREDITS.md` comme créé pour Atémi dans ce dépôt. | **NON VÉRIFIÉE** matériellement — déclaration interne. | Présent. |
| `public/images/placeholders/category.svg` | SVG local | Fallback neutre catégorie. | Déclaré dans `docs/design/CREDITS.md` comme créé pour Atémi dans ce dépôt. | **NON VÉRIFIÉE** matériellement — déclaration interne. | Présent, utilisé par `src/lib/category-imagery.ts`. |
| `public/images/placeholders/product.svg` | SVG local | Fallback neutre produit. | Déclaré dans `docs/design/CREDITS.md` comme créé pour Atémi dans ce dépôt. | **NON VÉRIFIÉE** matériellement — déclaration interne. | Présent, utilisé par ProductCard/ProductImage/category fallback. |

## Visuels externes / distants

| Source | État dans le code | Preuve/licence | Statut |
|---|---|---|---|
| Supabase Storage (`*.supabase.co/storage/v1/object/public/**`) | Autorisé par `next.config.mjs` et `src/lib/image-loader.ts`. Source réelle des photos produit. | **NON VÉRIFIÉE** — droits/provenance dépendants des fiches produit en base; aucune preuve matière jointe. | Usage attendu. |
| Unsplash (`images.unsplash.com`) | Autorisé par `next.config.mjs` et `image-loader.ts`; **aucun usage trouvé dans `src/`**. | **NON VÉRIFIÉE** / finalité non démontrée. | UX-39: hôte autorisé sans usage runtime constaté. **NON MODIFIÉ** (fichier non autorisé). |
| Pexels (`images.pexels.com`) | Autorisé par `next.config.mjs` et `image-loader.ts`; **aucun usage trouvé dans `src/`**. | **NON VÉRIFIÉE** / finalité non démontrée. | UX-39: hôte autorisé sans usage runtime constaté. **NON MODIFIÉ** (fichier non autorisé). |

## Polices

| Ressource | Déclaration | Preuve matière dans le dépôt | Statut |
|---|---|---|---|
| Manrope, Inter via `next/font` / Google Fonts | `docs/design/CREDITS.md` déclare SIL Open Font License. | **NON VÉRIFIÉE** — aucun fichier de licence OFL ou capture de preuve joint au dépôt lors de cet audit. | Déclaration présente, preuve matérielle absente. |

## Constats UX ciblés

### UX-39 — Hôtes Unsplash/Pexels autorisés sans usage réel
- **Constat**: `next.config.mjs` autorise `images.unsplash.com` et `images.pexels.com` (remotePatterns + CSP `img-src`/`connect-src`); `src/lib/image-loader.ts` les autorise aussi. Recherche `src/` sans usage effectif.
- **Action Phase 4**: **NON FAIT** (fichiers `next.config.mjs` et `src/lib/image-loader.ts` hors liste autorisée). Risque faible mais surface de configuration inutile.
- **Recommandation**: retirer ces hôtes ou documenter explicitement leur finalité future.

### UX-40 — `hero-catalogue.webp` obsolète
- **Constat**: `public/images/hero-catalogue.webp` existe mais n’est pas référencé dans `src/`. `docs/PRODUCTION_READINESS.md` le cite encore comme visible.
- **Action Phase 4**: **NON FAIT** (suppression d’asset et mise à jour doc hors fichiers autorisés). 
- **Recommandation**: supprimer l’asset ou mettre à jour `docs/PRODUCTION_READINESS.md`.

### UX-41 — `sizes` ProductGrid/ProductImage
- **Constat**: cartes produit en scroll horizontal mobile à ~260px avec `sizes` déclarant `50vw` sur mobile.
- **Action Phase 4**: **FAIT** dans fichiers autorisés.
  - `src/components/home/ProductImage.tsx`: `sizes` par défaut `"(max-width: 639px) 260px, (max-width: 1023px) 50vw, 25vw"`, prop `sizes` exposée.
  - `src/components/home/ProductGrid.tsx`: passe `sizes="(max-width: 639px) 260px, (max-width: 1023px) 50vw, 25vw"`.

### UX-42 — Images produits similaires (`products/[slug]/page.tsx`)
- **Constat audit**: images à dimensions fixes sans `sizes` dans grille 2 colonnes mobile.
- **Action Phase 4**: **NON FAIT** — `src/app/products/[slug]/page.tsx` est hors liste autorisée (zone SEO/pages produits d’un autre agent).
- **Recommandation**: utiliser `fill` + `sizes` adaptés ou ajouter `sizes` explicite aux images à largeur fixe.

### UX-45 — Licences/provenance
- **Constat**: `docs/design/CREDITS.md` et `ASSET-MANIFEST.md` contiennent des déclarations, mais aucune preuve matérielle (fichiers de licence, factures, autorisations, captures de source) n’a été consultée/ajoutée.
- **Statut**: **NON VÉRIFIÉ**. Ne pas considérer les visuels/polices comme conformes sans preuve matière.

## Résumé

| ID | Statut | Détail |
|---|---|---|
| UX-39 | NON FAIT | Config hôtes hors fichiers autorisés. |
| UX-40 | NON FAIT | Asset/doc obsolète hors fichiers autorisés. |
| UX-41 | FAIT | `sizes` corrigés dans ProductGrid/ProductImage. |
| UX-42 | NON FAIT | Page produit hors fichiers autorisés. |
| UX-45 | NON VÉRIFIÉ | Déclarations présentes, preuves matérielles absentes. |
