# Système de design ATEMI — Phase 3

Ce système de design est additif. Durant cette phase, ses variables et composants ne sont appliqués ni à la boutique existante ni aux espaces client, vendeur ou administrateur.

## Fondations de marque

| Jeton | Valeur | Usage prévu |
|---|---|---|
| `atemi-forest` | `#252A27` | Alias historique identique à `atemi-charcoal` (la palette n’utilise plus de vert) ; actions principales, accents de marque, liens importants |
| `atemi-ivory` | `#F7F5EF` | Fond chaud principal |
| `atemi-terracotta` | `#D97757` | Accents décoratifs et grandes surfaces, pas de petit texte blanc |
| `atemi-terracotta-text` | `#A64F36` | Texte terracotta accessible sur fond clair |
| `atemi-sand` | `#E9E0D2` | Surfaces secondaires et séparateurs |
| `atemi-charcoal` | `#252A27` | Texte principal |
| `atemi-muted` | `#626963` | Texte secondaire |

Les estimations de contraste utilisent la luminance relative WCAG en sRGB. Charbon/ivoire (`atemi-forest` et `atemi-charcoal`, valeurs identiques) : environ 13,5:1 ; terracotta d’origine/ivoire : 2,9:1 ; terracotta pour le texte/ivoire : 5,1:1. Avant d’intégrer ces jetons aux pages de production, vérifier chaque combinaison réelle de texte et de fond, les couleurs d’état, les indicateurs de focus et les états désactivés.

Les couleurs de premier plan et de surface pour les états de succès, d’erreur, d’avertissement et d’information sont définies séparément. Ces couleurs sémantiques doivent rester indépendantes de la palette de marque.

Les alias typographiques réservent **Manrope 500/600/700** aux titres et **Inter 400/500/600/700** au texte courant et aux interfaces. Elles sont servies par une feuille Google Fonts (un `<link rel="stylesheet">` dans la mise en page racine), choix « offline-safe » qui évite le téléchargement à la compilation propre à `next/font` ; leurs classes sont appliquées aux pages publiques portant la nouvelle identité, tandis que le corps des espaces historiques conserve sa police système.

L’échelle d’espacement repose sur une base de 4 px (`atemi-1` à `atemi-16`) ; les rayons vont de 8 px à la forme pilule et les cartes utilisent une ombre discrète. Les niveaux de superposition (en-tête, panneau, notification) et les durées d’animation de 150/200 ms sont centralisés dans des propriétés CSS personnalisées. Toute nouvelle animation doit respecter les préférences `motion-reduce`.

## Composants et limites d’intégration actuelles

Les composants de base se trouvent dans `src/components/design-system/primitives.tsx` :

- `Button` : variantes principale, secondaire, discrète et destructive ; états natifs de désactivation et de focus.
- `TextField`, `SelectField`, `CheckboxField` : libellés explicites, aide, association des erreurs et hauteur minimale de contrôle de 44 px.
- `Badge` : neutre, promotion, nouveauté, en stock et indisponible. N’afficher que des états issus de données réelles.
- `Price` : format XOF via le formateur existant ; le prix de comparaison n’apparaît que s’il dépasse le prix actif.
- `ProductCard` : données produit réelles uniquement, image au ratio 4:5, remplacement neutre si l’image manque, aucune note ni remise supposée.
- `QuantityStepper` : contrôle piloté avec limites minimale et maximale et commandes libellées.
- `Rating` : rien n’est affiché sans note numérique et nombre d’avis positif.
- `AccordionItem` : éléments natifs `<details>/<summary>` utilisables au clavier.
- `Banner`, `EmptyState`, `ErrorState`, `Skeleton`, `TrustBar`, `Section`, `Container`.

`Tabs` ajoute la navigation au clavier avec les flèches, Début et Fin. `Dialog` utilise la modalité native de `<dialog>` et peut être centré ou aligné à droite. `Breadcrumbs` reste la référence, car il produit aussi des données structurées. `ToastProvider` reste le système de notifications. L’en-tête et le pied de page adoptent la palette ATEMI sur les routes publiques de découverte ; leurs styles historiques sont conservés dans les espaces compte, panier/paiement, vendeur et administration. La carte produit existante conserve ses données et son comportement d’aperçu/panier, tout en adoptant le nouveau style dans le catalogue.

## Règles d’utilisation

1. Privilégier une composition rendue côté serveur ; réserver les composants client aux interactions avec état.
2. Rendre les contrôles utilisables au clavier, visibles au focus et munis de libellés. Ne pas réserver les actions essentielles au survol.
3. Utiliser le vert pour les actions principales et réserver la terracotta aux accents. Ne jamais utiliser la terracotta d’origine pour du petit texte blanc.
4. Ne pas inventer de prix, notes, stocks, catégories, offres, arguments vendeur, promesses de livraison ou éléments de réassurance.
5. Utiliser les médias produit réels provenant de la source Supabase existante. En leur absence, préférer un espace réservé neutre à la photo d’un autre produit.
6. Lors d’une migration, préserver la logique métier, les contrats d’API, les valeurs `data-testid`, les identifiants ainsi que le comportement existant du panier, des commandes et des paiements.
7. Respecter `prefers-reduced-motion` ; les transitions servent le retour d’interaction, pas la décoration.
8. Conserver les anciens jetons pour les zones historiques jusqu’à leur phase de migration dédiée. Éviter les remplacements globaux des classes `primary-*`, `accent-*` ou des polices du corps.

## Aperçu et validation

La route `/design-system` n’est accessible qu’en développement ; en dehors de cet environnement, elle renvoie une page introuvable. L’aperçu n’utilise aucun produit réel et est signalé comme référence réservée au développement. Les cas limites des primitives et le clavier des onglets sont couverts dans `src/components/design-system/__tests__/`.

Les pages publiques d’accueil, de catalogue, de détail produit et d’information utilisent maintenant les jetons ATEMI. Les images produit continuent de provenir de la boutique ; un SVG abstrait local remplace toute photo manquante. Les parcours panier/paiement et les zones compte, vendeur et administration gardent leur logique et leur présentation historique. Aucune API ni logique métier de commande n’a été modifiée.
