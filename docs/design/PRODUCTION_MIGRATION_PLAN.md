# Plan d'application production — Modèle cosmétique (NON EXÉCUTÉ)

> Statut : **plan uniquement**. Aucune migration n'a été appliquée sur la base
> de production dans la Phase 2. Application = autorisation explicite séparée.

## Périmètre

| Fichier | Nature | Ordre |
|---|---|---|
| `supabase/migrations/20261206100000_saspay_checkout_sessions.sql` (préexistant, routine SasPay) | Nouvelle table sessions + index | 1 (prérequis paiement SasPay) |
| `supabase/migrations/20261212120000_cosmetic_catalog.sql` | Additive : `brands`, `category_attributes`, `attribute_values`, `product_attribute_values`, `product_variants`, `product_reviews`, `product_delivery_zones`, colonnes nullables `products.brand_id/compare_at_price/ingredients`, RLS + GRANT + triggers | 2 |

Aucune suppression de table/colonne/RPC/trigger/policy. Les colonnes ajoutées
sont nullables : le code actuel fonctionne avant comme après (le frontend
dégrade proprement si les tables sont absentes).

## Avant application (check-list opérateur + autorisation)

1. Backup production vérifié (horodatage, restauration testée sur projet jetable).
2. `supabase migration list` : confirmer l'ordre réel distant vs fichiers locaux
   (les migrations « NON APPLIQUÉES » antérieures doivent être arbitrées avant).
3. Dry-run complet sur un projet sandbox cloné (mêmes migrations dans l'ordre),
   puis `supabase db lint` et revue des policies affichées par
   `pg_policies` pour chaque nouvelle table.
4. Vérifier l'existence en production des helpers `is_admin()` et
   `get_my_vendor_id()` avec les signatures utilisées par la Phase 2.
5. Fenêtre courte, trafic faible ; annoncer le gel d'écriture vendeur si besoin.

## Application

```bash
supabase link --project-ref <PROD_REF>   # uniquement après autorisation explicite
supabase migration list                  # contrôle d'ordre
supabase db push                         # 20261206100000 puis 20261212120000
```

## Vérifications post-application (mêmes requêtes que le test local Phase 2)

- En rôle `anon` : marques actives lisibles, variantes visibles uniquement si
  produit `active` non supprimé, avis visibles uniquement `approved`.
- En rôle `authenticated` client : insertion d'avis avec `customer_id = auth.uid()`
  uniquement, statut `pending` forcé ; `is_verified_purchase` calculé par le
  trigger (`true` seulement si commande livrée du client contenant le produit).
- En rôle vendeur : écritures variantes/attributs limitées à ses produits
  (`get_my_vendor_id()`), refus ailleurs.
- Catalogue : facettes visibles seulement si définitions + valeurs réelles ;
  compteurs = produits actifs du périmètre catégorie.
- Paiement SasPay : initiation crée la session `creating` avant l'appel
  fournisseur ; rejeu webhook = réponse stockée, aucun double RPC.

## Retour arrière

- **Code :** revert du commit de déploiement (le frontend tolère l'absence des
  tables; les champs cosmétiques optionnels deviennent inertes).
- **Données :** les nouvelles tables/colonnes sont additives et nullables.
  En cas d'urgence, les détacher de l'application suffit ; la suppression
  physique (`DROP`) exige une nouvelle autorisation et un backup préalable —
  elle n'est **pas** recommandée en incident (perte des saisies vendeurs).
- Aucun effet sur les tables historiques, commandes ou paiements existants.

## Hors périmètre de ce plan

- Application elle-même, `db push` distant, rotation de secrets, DNS, Vercel
  Production, activation du paiement réel, envoi d'e-mails réels.
- Intégration commande par variante (le RPC de commande reste au niveau
  produit ; les prix/stocks de variantes sont informatifs côté fiche tant
  qu'une migration commande dédiée n'est pas livres et autorisée).
