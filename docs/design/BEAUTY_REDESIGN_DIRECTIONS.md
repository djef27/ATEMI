# Phase 3/4 — Recherche visuelle et directions artistiques

**Statut de recherche :** captures navigateur réelles en cours. À ce stade, observations directes confirmées :

- **Sephora : inaccessible depuis l’environnement de capture** — page « Access Denied » (Akamai/EdgeSuite). Aucune observation d’interface Sephora ne sera inventée.
- **Ulta : accessible** — header utilitaire dense, navigation Shop/New/Brands/Deals/Discover/Services, recherche visible, compte/panier ; hero promotionnel très saturé ; popup Rewards visible dès l’accueil ; zones produit en squelettes au moment de capture.
- **Glossier : accessible** — header fin avec catégories Fragrance/Makeup/Skincare/Balms/Body/Goods/Sets/Shop All, recherche, compte, bag ; campagne bleu électrique très démonstrative, typographie XXL, promotion dominante.
- Enseignements Baymard et Luvme Hair fournis dans le brief : à confirmer/compléter avec le JSON de captures final avant validation définitive de la recherche.

Aucun site de référence n’est copié. Les captures servent uniquement à documenter des patterns généraux (hiérarchie, densité, navigation, réassurance, mobile).

## Direction 1 — « Atelier » (recommandée par défaut)

- **Positionnement :** maison de beauté contemporaine, ton éditorial, assurance discrète.
- **Palette :** encre `#14110F`, pierre `#EFEAE4`, blanc chaud `#FAF8F5`, accent unique cuivre mat `#B4683F`.
- **Typographies :** serif éditoriale à fort contraste pour les titres, grotesque neutre pour l’interface.
- **Compositions :** grandes images cadrées serré, titres XL, grille asymétrique, beaucoup d’air, fonds neutres.
- **Photographie :** lumière douce et dure combinées, fonds pierre unis, gros plans de matière ; produits réels uniquement.
- **Navigation :** méga-menu sobre, catégories en liste typographique, recherche visible.
- **Animations :** révélations au scroll 300–700 ms, survols de cartes sobres, tiroir panier si implémenté proprement ; `prefers-reduced-motion` respecté.
- **Avantages :** distinctif, premium, fidélité des teintes de maquillage/cheveux sur fonds neutres.
- **Limites :** exige de bonnes photos ; risque d’austérité si le catalogue visuel est faible.
- **Enrichissement pédagogique :** guides de choix perruques/teintes/routine, réassurance visible avant paiement.

## Direction 2 — « Pulp »

- **Positionnement :** beauté ludique, accessible, communauté et tendances.
- **Palette :** aubergine `#2B1030`, mandarine `#FF6B2C`, lilas `#C9B6FF`, crème `#FFF6EC`.
- **Typographies :** grotesque large expressif + sans-serif humaniste.
- **Compositions :** blocs colorés, cartes arrondies, stickers de bénéfices.
- **Photographie :** fonds saturés, packshots pop.
- **Animations :** rebonds, marquees, effets démonstratifs.
- **Avantages :** mémorable, jeune, énergie immédiate.
- **Limites :** moins « luxe », risque de saturation et de distorsion des teintes produit.

## Direction 3 — « Clinique chaude »

- **Positionnement :** expertise accessible, pédagogie, résultats présentés prudemment.
- **Palette :** vert sauge profond `#2F4A3E`, sable `#E8DFD0`, blanc cassé `#FBF9F4`, accent corail `#E4714F`.
- **Typographies :** serif humaniste douce + sans-serif géométrique.
- **Compositions :** modules d’information clairs, comparateurs, guides interactifs.
- **Photographie :** lumière naturelle, mains, textures, usage réel.
- **Animations :** minimales et fonctionnelles.
- **Avantages :** rassurant, très lisible pour filtres denses et guides.
- **Limites :** moins spectaculaire ; risque de rendu générique « santé ».

## Recommandation

**Direction 1 « Atelier »**, enrichie des guides et de la clarté informationnelle de la direction 3.

Raisons :

1. L’offre mélange perruques, maquillage et soins : les fonds neutres préservent la fidélité des teintes.
2. L’identité reste internationale et sans référence géographique/culturelle imposée.
3. Le serif éditorial + grotesque neutre correspond à l’existant technique (Fraunces + Inter) et limite le risque de régression.
4. Le repli photographique est clair : packshots produits réels sur fond pierre uni plutôt que fausses campagnes.

## Noms proposés — disponibilité apparente seulement

Aucun nom n’est appliqué. Le nom commercial, le domaine, les URLs et les métadonnées de production restent inchangés sans approbation écrite. Les vérifications ci-dessous sont des recherches web publiques limitées, **pas une recherche juridique de marques**.

| Nom | Prononciation | Inspiration / personnalité | Slogan possible | Direction logo | Disponibilité apparente relevée |
|---|---|---|---|---|---|
| **Lumivé** | loo-mee-VAY | « lumière » + « vie » ; éclat, vitalité | « Révélez votre éclat. » | Wordmark serif, point cuivre | **Conflit apparent** : LumiVe Beauty, LUMIVÉ skincare, Lumieve/Lumivie visibles |
| **Orelle** | o-RELL | Écho « or » + « elle » ; raffinement | « Beauté, en toute élégance. » | Serif fine, monogramme O | **Conflit apparent** : ORELLE skincare, Orelle Beauty, O’RELLE |
| **Kelora** | keh-LOR-ah | Sonorité douce, internationale | « Soins, style, assurance. » | Wordmark géométrique, K + point cuivre | Aucune marque beauté exacte relevée ; Kelora Fashion, Kelora Robotics et Kelora cybersécurité existent ; proximité Kora/Kalora à examiner |
| **Vérane** | veh-RAN | Vérité + sérénité ; prénom, proximité | « La beauté qui vous ressemble. » | Serif éditoriale, accent aigu en signature | Aucune marque cosmétique exacte relevée ; Maison Verane (luxe) et Verana Cosmetics sont proches ; prénom d’une dirigeante beauté relevé sans conflit direct |
| **Soléna** | so-LEH-nah | Roi soleil + terminaison féminine ; chaleur maîtrisée | « Chaque jour, plus rayonnante. » | Serif lumineuse, soleil discret | **Conflit apparent** : Soléna Skin, Solena tools, Solané Cosmetics |

### Lecture honnête

- Aucun de ces noms ne peut être déclaré « disponible » sans recherches INPI, EUIPO, WIPO, USPTO, OAPI (pertinent pour l’Afrique de l’Ouest), registres locaux, domaines des classes souhaitées et réseaux sociaux.
- Sur la seule base des recherches publiques effectuées, **Kelora** et **Vérane** sont les deux pistes les moins directement conflictuelles en cosmétique, sous réserve expresse de vérification juridique et de disponibilité de domaine.
- **Recommandation de travail : conserver `Atémi` comme nom actuel tant qu’aucune approbation n’est donnée.** Toute proposition ci-dessus reste un document de décision, pas un renommage.

## Système visuel de travail (Atelier)

- **Palette officielle de travail :** encre `#14110F`, pierre `#EFEAE4`, blanc chaud `#FAF8F5`, cuivre mat `#B4683F`, texte cuivre accessible à valider par contraste, muted brun-gris.
- **Typographie :** Fraunces (titres éditoriaux) + Inter (interface/corps). Objectif : réduire les familles réellement utiles.
- **Photographie :** produits réels uniquement ; ratios produit 4:5, collection 1:1, hero desktop 16:9 ou 4:5 mobile selon cadrage réel ; WebP/AVIF quand la source le permet ; `sizes`, lazy loading hors hero, placeholders neutres si photo absente. Aucune image inventée représentant un produit réel.
- **Principes graphiques :** hairlines pierre, un seul accent, grands blancs, cartes sobres, badges uniquement si données réelles (stock, nouveauté prouvée, promotion réelle), focus visible.
- **Ton éditorial :** phrases courtes et précises ; pas de superlatifs vides ; pas de promesses médicales, d’ingrédients ou de certifications inventés.

## Décision de poursuite

Sur la base du brief (« continue avec la direction recommandée si je n’ai pas répondu »), **Atelier est retenue comme direction de travail réversible**. Le nom commercial reste `Atémi`.
