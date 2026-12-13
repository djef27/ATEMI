# Système de design ATEMI — direction éditoriale

Ce système de design guide la reprise progressive des pages publiques. La référence partagée inspire les compositions éditoriales et la place accordée aux vraies images produit; aucun visuel, texte ou composant de la maquette de référence n’est repris. Les espaces client, vendeur et administrateur gardent leurs interfaces historiques.

## Fondations de marque

| Jeton | Valeur | Usage prévu |
|---|---|---|
| `atemi-forest` | `#14110F` | Alias historique vers `atemi-charcoal` ; actions principales, accents de marque, liens importants. Le vert sauge reste limité aux surfaces d’accent et ne domine pas l’interface. |
| `atemi-ivory` | `#FAF8F5` | Fond chaud principal |
| `atemi-terracotta` | `#B4683F` | Accents décoratifs et grandes surfaces, pas de petit texte blanc |
| `atemi-terracotta-text` | `#8A4B28` | Texte cuivre accessible sur fond clair |
| `atemi-sand` | `#EFEAE4` | Surfaces secondaires et séparateurs |
| `atemi-charcoal` | `#14110F` | Texte principal |
| `atemi-muted` | `#66584E` | Texte secondaire |
| `atemi-sage` | `#D2DDBF` | Surface de marque fusionnée (référence Velvety) : fonds de section, sélecteurs actifs, filets sur fond sombre — jamais comme texte sur ivoire |
| `atemi-sage-surface` | `#EEF2E6` | Fond de section très doux (hero du catalogue, encarts) |
| `atemi-sage-text` | `#3F4F3C` | Texte ou libellé sur fond ivoire ou sage-surface (contraste ≥ 4,5:1 vérifié par `velvety-fusion.test.ts`) |

Les trois jetons `sage` proviennent de la fusion avec la maquette de référence « Velvety » : seule la couleur `#D2DDBF` relevée sur la capture a été reprise ; aucun asset, composant ou police du kit n’a été copié (conditions et licence du kit `NON VÉRIFIÉES`). La surface et le texte sage sont des dérivés locaux, contrôlés par calcul de contraste WCAG.

Les estimations de contraste utilisent la luminance relative WCAG en sRGB. Charbon/ivoire (`atemi-forest` et `atemi-charcoal`, valeurs identiques) : environ 17,74:1 ; cuivre décoratif/ivoire : 3,97:1 (jamais en petit texte) ; cuivre pour le texte/ivoire : 6,35:1. Avant d’intégrer ces jetons aux pages de production, vérifier chaque combinaison réelle de texte et de fond, les couleurs d’état, les indicateurs de focus et les états désactivés.

Les couleurs de premier plan et de surface pour les états de succès, d’erreur, d’avertissement et d’information sont définies séparément. Ces couleurs sémantiques doivent rester indépendantes de la palette de marque.

Les alias typographiques réservent **Fraunces** aux titres éditoriaux et **Inter 400/500/600/700** au texte courant et aux interfaces. Elles sont auto-hébergées en WOFF2 variable via `@font-face` (`src/app/globals.css`, fichiers `public/fonts/`, `display: swap`, replis à métriques ajustées, préchargées dans la mise en page racine — Phase 4 §4.1, correctif du CLS footer ; `next/font/google` échoue au build Vercel, d'où le chargement manuel) ; leurs classes sont appliquées aux pages publiques portant la nouvelle identité, tandis que le corps des espaces historiques conserve sa police système.

La fusion Velvety ajoute la serif éditoriale **Fraunces 500/600/700** (`--font-atemi-serif`, classe `font-atemiSerif`), chargée via `@font-face` auto-hébergée dans `src/app/globals.css` (même mécanisme que Inter, préchargée dans `src/app/layout.tsx`). Fraunces est distribuée sous **SIL Open Font License** et sert de substitut ouvert à la police **IvyMode Light** de la maquette, dont la licence commerciale reste `NON VÉRIFIÉE` et qui n’est donc pas utilisée. `font-atemiSerif` est réservée aux titres des pages clés : hero d’accueil, en-têtes de section, hero du catalogue et titre de fiche produit.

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
3. Réserver les actions principales au charbon (`btn-primary`) et les accents à la terracotta ; le sage (`atemi-sage`, `atemi-sage-surface`) sert aux surfaces, filets et sélecteurs actifs, jamais comme texte sur ivoire. Ne jamais utiliser la terracotta d’origine pour du petit texte blanc.
4. Ne pas inventer de prix, notes, stocks, catégories, offres, arguments vendeur, promesses de livraison ou éléments de réassurance.
5. Utiliser les médias produit réels provenant de la source Supabase existante. En leur absence, préférer un espace réservé neutre à la photo d’un autre produit.
6. Lors d’une migration, préserver la logique métier, les contrats d’API, les valeurs `data-testid`, les identifiants ainsi que le comportement existant du panier, des commandes et des paiements.
7. Respecter `prefers-reduced-motion` ; les transitions servent le retour d’interaction, pas la décoration.
8. Conserver les anciens jetons pour les zones historiques jusqu’à leur phase de migration dédiée. Éviter les remplacements globaux des classes `primary-*`, `accent-*` ou des polices du corps.

## Aperçu et validation

La route `/design-system` n’est accessible qu’en développement ; en dehors de cet environnement, elle renvoie une page introuvable. L’aperçu n’utilise aucun produit réel et est signalé comme référence réservée au développement. Les cas limites des primitives et le clavier des onglets sont couverts dans `src/components/design-system/__tests__/`.

L’accueil, le catalogue, les fiches produit et la page À propos adoptent une composition éditoriale, des fonds ivoire/sable, des titres Fraunces et des accents terracotta/sauge limités. Le hero du catalogue utilise un produit réel du résultat courant lorsqu’une photo existe. Les images produit continuent de provenir de la boutique; un SVG abstrait local remplace toute photo manquante. Le panier/paiement et les espaces compte, vendeur et administration gardent leur logique et leur présentation historique. Aucune API ni logique métier de commande n’a été modifiée.
