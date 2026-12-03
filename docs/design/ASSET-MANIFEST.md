# Manifeste des ressources visuelles

Les photos de produit restent hébergées dans la source Supabase actuelle. Ce manifeste décrit les ressources nécessaires sans télécharger de photos de stock.

| Emplacement | Ressource / besoin | Dimensions et format cible | Usage et état |
|---|---|---|---|
| `public/images/brand/` | Logo officiel Atémi (versions horizontale, compacte et claire) | SVG vectoriel, zone de dessin proportionnelle au logo ; variantes exportables en 320 × 80 px | Aucun logo source fourni. L’interface emploie provisoirement le nom typographique « Atémi » ; ne pas créer un faux logo. |
| `public/images/banners/` | Visuel de campagne, seulement lorsqu’une campagne réelle existe | 2400 × 1200 px, WebP/AVIF, sujet important dans la moitié droite, sans texte incrusté | Aucun visuel de campagne ajouté. Le bandeau d’accueil utilise le produit réel sélectionné et des surfaces CSS. |
| `public/images/categories/` | Photo réelle par catégorie, si validée par l’équipe | 1200 × 1600 px, WebP/AVIF, ratio 3:4 | Les images enregistrées dans `categories.image_url` sont utilisées ; sinon le motif abstrait local prend le relais. |
| `public/images/editorial/` | Photographie d’ambiance ATEMI avec droits confirmés | 1600 × 2000 px (4:5) ou 2400 × 1350 px (16:9), WebP/AVIF | Aucune photo d’ambiance ajoutée ; fournir la provenance et les droits avant intégration. |
| `public/images/placeholders/product.svg` | Motif neutre indiquant une photo produit manquante | SVG, ratio 4:5, viewBox 800 × 1000 | Créé dans le dépôt ; ce n’est pas une photo de produit. |
| `public/images/editorial/empty-cart.svg` | Illustration abstraite pour le panier vide | SVG, viewBox 800 × 600 | Créée dans le dépôt ; motif graphique sans produit ni texte promotionnel. |
| `public/images/editorial/checkout-motif.svg` | Motif décoratif du bandeau de commande | SVG, viewBox 600 × 400 | Créé dans le dépôt ; illustration abstraite, purement décorative. |
| `public/images/placeholders/category.svg` | Motif neutre pour une catégorie sans photo | SVG, ratio 3:4, viewBox 900 × 1200 | Créé dans le dépôt ; ce n’est pas une photo de catégorie. |
| Source de médias Supabase | Photos véritables des produits | Les ratios d’affichage sont adaptés selon le composant ; conserver le fichier source et les métadonnées existantes | Source de vérité, non copiée dans `public/`. |

### Contrôles avant ajout d’un visuel

1. Confirmer le propriétaire, la licence et les éventuelles autorisations de personnes représentées.
2. Vérifier le cadrage mobile/desktop et fournir une description alternative utile ; un visuel purement décoratif a `alt=""`.
3. Optimiser le poids sans remplacer ni recadrer le fichier source des produits.
4. Ajouter la ressource et sa provenance à `CREDITS.md`.
