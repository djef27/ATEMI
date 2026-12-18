# LEGAL_AND_CONTENT_CHECKLIST — Pages légales et contenu réel requis avant production 🔒

> Aucun de ces éléments n'a été produit par l'agent : les emplacements de code sont indiqués pour que l'opérateur (ou son conseil) fournisse les textes et données réels.

## Pages légales à fournir ou valider

| Document | Emplacement dans le code | Statut à vérifier par l'opérateur |
|---|---|---|
| Conditions générales de vente (CGV) | `src/app/cgv/page.tsx` | Texte réel validé juridiquement (prix, paiement intégral sans acompte, rétractation, litiges) |
| Politique de confidentialité | `src/app/politique-de-confidentialite/page.tsx` | Données collectées (comptes, commandes, newsletters), durées de conservation, droits des personnes, sous-traitants (Supabase, Vercel, Brevo, SasPay…) |
| Politique de livraison et retours | Sections livraison du checkout + `/comment-ca-marche` | Zones desservies réelles = `product_delivery_zones` / zones admin ; délais et frais réels |
| Mentions légales (éditeur, hébergeur, responsable de traitement) | Footer (`src/components/footer-inner.tsx`) | Raison sociale, adresse, SIRET/RCCM selon le pays d'établissement, hébergeur |
| Informations contact | `NEXT_PUBLIC_CONTACT_*` + `src/lib/site-config.ts` | Coordonnées réelles et joignables |

## Contenu réel requis (rien n'est inventé par le code)

| Contenu | Où il s'affiche | Source attendue |
|---|---|---|
| Inventaire produits (nom, slug, description, prix, stock, images produit) | Catalogue, fiche, accueil | Back-office vendeur/admin connecté à la base réelle |
| Marques (`brands`) | Fiche, filtre catalogue, cartes | Table `brands` alimentée par l'opérateur |
| Attributs par catégorie (`category_attributes`, `attribute_values`, `product_attribute_values`) | Facettes catalogue dynamiques | Attribution réelle par produit (aucune facette n'est fabriquée si les données absentes) |
| Variantes (`product_variants` : teinte, longueur, prix, stock) | Fiche (sélecteur), panier, checkout | Back-office (création via « Variantes » dans les formulaires vendeur/admin) |
| Prix barré (`compare_at_price`) | Cartes et fiche (affiché seulement si > prix de vente) | Données réelles uniquement |
| Ingrédients (`ingredients`) | Fiche produit, si renseignés | Déclaration fabricant vérifiée |
| Avis clients (`product_reviews`) | Fiche produit | Uniquement des avis liés à une commande livrée (trigger vérifié) et approuvés |
| Photos produits avec droits | Galerie, cartes | Shooting selon `docs/design/PHOTO_BRIEF.md` + confirmation écrite de droits |
| Photos d'ambiance | Hero/éditorial si aucun produit vedette | Déjà licenciées Pexels (`docs/design/IMAGE_LICENSES.md`) — à remplacer par des visuels maison à terme |
| Zones de livraison | Checkout (géographie dynamique + devis serveur) | Paramétrage admin réel (`/admin/livraison`) |

## Règles de conformité déjà appliquées par le code

- Aucun attribut, avis, prix barré ou chiffre n'est affiché sans donnée réelle correspondante (sections masquées sinon).
- Les avis exigent une commande livrée du même client (trigger `is_verified_purchase`).
- Les prix affichés au panier/checkout proviennent du devis serveur et des lignes persistées, jamais recalculés côté client.
- Branding neutre (`Atémi`), aucune mention géographique/culturelle dans les métadonnées, le hero, le footer ou les e-mails (vérifié par grep en Phase 5 §4.7).
