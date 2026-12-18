# Refonte — Modern African Beauty Luxury

> **Document historique supplanté le 2026-12-12.** La direction active est « Atelier » dans `BEAUTY_REDESIGN_DIRECTIONS.md` : aucun positionnement géographique ou culturel dans le branding. Ne pas appliquer les formulations géographiques ci-dessous.

**Branche :** `refonte-cosmetique-premium`  
**Marque :** `Atémi` conservée ; aucun renommage / DNS / URLs / secrets / backend métier.  
**Propositions séparées :** `BRAND-PROPOSALS.md`, logos `docs/design/logo-proposals`.  

## Direction artistique appliquée

- Identité `Modern African Beauty Luxury`, sans copier Rare Beauty, Rhode, Glossier, Fenty, Aesop, etc.
- Palette : ivoire `#F8F4ED`, champagne `#E7DCCB`, brun `#2B1F1B`, muted `#6C5B55`, bordeaux/terracotta `#8E4A3D`, accent `#BF6F5F`, sage conservé secondaire.
- Typographie : **Cormorant Garamond** display + **Fraunces** éditoriale + **Inter** corps. Licences ouvertes ; pas d'asset externe copié.
- Espacement généreux, cards arrondies, hairlines, ombres douces, images produit réelles, micro-interactions `transform` + `opacity`, `motion-reduce`, focus visibles.
- Voice : prémium, calme, précise ; pas de promesses santé/médicales, ingrédients, prix promos, avis, certifications ou livraison inventés.

## Pages & composants

### Publics restylés / améliorés
- **Accueil `src/app/page.tsx` pipeline conservé**, `HeroSection` refonte, `CategoryGrid`, `CategoryCard`, `ProductGrid`, `ProductCard`, `SectionHeader`, sections existantes conservées, ScrollReveal.
- **Header/Footer** : shared retheme, navigation + menu mobile conservés + corrigés, recherche, panier, compte.
- **Catalogue / catégories / recherche / produit** : shared retheme, gallery/zoom conservés, données produit, variantes, stock, descriptions, reviews existantes ; aucun contenu inventé.
- **Panier / checkout** : shared retheme, parcours + validations + serveur + paiement conservés, SasPay inchangé.
- **Connexion / inscription / mot de passe / profil / commandes / suivi / contact / légal** : shared retheme.
- **Vendeur / admin** : shared retheme non destructive ; aucune suppression d'action ; aucun test production.

### Hero
- Accroche `Le beau se révèle. Rituels inspirés par l’Afrique.`
- Sous-titre lié à vendeurs + beauté + soins + accessoires + Bénin, sans assurer catalogue cosmétique exclusivement.
- `featuredProduct` réel si disponible ; fallback hero existing; alt produit ; lien produit.
- CTA `Découvrir les créations`, `Nouveautés`.
- Tags `Catalogue au Bénin`, `Informations produit vérifiées`, `Livraison selon votre zone`.
- No scroll / no invented hero.

## Gaps production

- **Images cosmétiques professionnelles + droits + photos produit représentatives** requis ; image model indisponible dans environnement ; aucun faux emballage.
- **Actual inventory cosmétique** requis pour collections cosmétiques ; aucun produit ajouté en base.
- Brand name rename `NURAKA` proposé mais non appliqué sans approbation + vérification registre + domaine + métadonnées.
- Visual browser screenshot inspection non disponible image input ; DOM + responsive + console tests only.
- Full production readiness external blockers inherited : paiement sandbox E2E, Supabase migrations, DNS, juridique, secrets, Brevo, etc.
