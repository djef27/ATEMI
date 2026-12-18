# Brief photo — Livraison demandée au propriétaire

Objectif : remplacer les visuels d'ambiance licenciés (Pexels, voir
`IMAGE_LICENSES.md`) et les placeholders par des **photographies réelles des
produits**, avec droits libérés pour usage commercial web. Aucun mannequin
identifiable sans accord écrit ; aucune marque visible non autorisée.

## Direction générale

- **Fond :** pierre chaude `#EFEAE4` ou blanc chaud `#FAF8F5`, uniforme, sans
  accessoires ni texte sur l'image produit.
- **Lumière :** diffuse, latérale 45°, aucun flash direct ; ombre portée douce
  et courte ; pas de surexposition sur les emballages blancs.
- **Couleur :** balance des blancs manuelle 5500 K, charte cohérente d'un
  produit à l'autre ; aucune retouche qui changerait la teinte réelle.
- **Recadrage :** produit entier dans la bordure, marge ≥ 8 % tout autour ;
  jamais coupé aux extrémités (dentelle, bouchon, extrémités de mèches visibles).
- **Net :** aucun flou de bougé, résolution native ≥ 3000 px sur le grand côté.
- **Fichiers :** noms ASCII sans accents : `<slug-produit>-<vue>.jpg`
  (vues : `face`, `dos`, `detail`, `texture`, `teinte`, `portee`).
  Ex. `perruque-lisse-40-fond.jpg`, `rouge-teinte-b-detail.jpg`.
  Fournir les originaux ; la compression WebP/AVIF est faite en production.

## Plans par catégorie

### Perruques / extensions (ratio fiche 4:5, catalogue 4:5)
1. Face : tête de présentation ou masse invisible, vue 3/4 avant, fond pierre.
2. Dos : longueur complète visible jusqu'aux pointes.
3. Détail dentelle/partie : gros plan net (raie, dentelle, nœuds).
4. Texture : mèche enroulée ou tendue montrant boucle/ondulation réelle.
5. Portée (optionnel, accord modèle) : de dos ou 3/4, visage hors champ de préférence.

### Maquillage (4:5)
1. Emballage fermé, face, étiquette lisible (si le vendeur en a le droit).
2. Ouvert / applicateur sorti, sans doigts.
3. Swatch teinte sur peau neutre ou sur fond pierre (la couleur livrée doit
   correspondre à la teinte sélectionnée en variante).
4. Détail texture (poudre crémeuse, fini brillant/mat réel).

### Soins visage / corps (4:5)
1. Emballage fermé face + dos étiquette (ingrédients si le vendeur les publie).
2. Ouvert, texture visible (cuillère propre ou spatule, jamais doigt dans le pot).
3. Rituel (optionnel) : application sur peau, mains uniquement.

### Cheveux (soins capillaires) (4:5)
1. Emballage face. 2. Ouvert/contenance. 3. Texture du produit (gel, huile, masque).

### Parfums (4:5)
1. Flacon face sur pierre, reflet maîtrisé (carte noire hors champ).
2. Capuchon retiré + vaporisateur. 3. Coffret si fourni avec le produit.

### Accessoires (4:5)
1. Produit face, 2. Détail matière/fermeture, 3. Échelle (main neutre ou règle discrète).

## Vues éditoriales (ambiance, remplace Pexels à terme)
- 3 images larges 3:2 : rituel capillaire, rituel soin, mains/textures neutres,
  palette pierre/encre, sans logo visible. Usage : sections éditoriales uniquement.

## Livrables par produit
- Minimum : face + 1 détail (et 1 vue portée/dos pour perruques).
- Confirmation écrite : droits de diffusion web + commerce, territoire visé,
  durée, théraires/interdits éventuels, nom du photographe/crédit souhaité.
- Pour chaque produit : caractéristiques réelles à associer aux photos
  (teinte, longueur, texture, densité, dentelle, contenance, ingrédients
  publiés par le fabricant) — **aucune caractéristique ne doit être devinée**
  par le photographe ni par l'agence.

## Formats techniques de réception
- Originaux JPEG haute qualité (ou RAW + JPEG), sRGB.
- La production génère WebP/AVIF, `srcset` 400/800/1200/1600, ratios fixes
  4:5 (fiche/catalogue) et 3:4 (catégories) pour un CLS nul.
