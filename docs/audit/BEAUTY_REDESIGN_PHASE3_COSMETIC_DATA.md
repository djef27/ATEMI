# Phase 3 §3.3 — Données cosmétiques : état complété (2026-12-13)

## Existant Phase 2 (inchangé, re-vérifié)

- **Modèle additif** — `supabase/migrations/20261212120000_cosmetic_catalog.sql` : `brands`, `category_attributes`, `attribute_values`, `product_attribute_values`, `product_variants`, `product_reviews` (trigger `is_verified_purchase` : commande livrée du même client exigée), `product_delivery_zones` ; colonnes produit nullable `brand_id`, `compare_at_price`, `ingredients` ; RLS strict (lecture anonyme limitée aux marques/attributs/variantes actives/avis approuvés, écritures admin ou vendeur propriétaire), GRANT explicites.
- **Seed DEMO** — `supabase/seed-demo.sql` (idempotent, refuse les bases production).
- **Front** — fiche : marque, prix barré seulement si `compare_at_price > selling_price` (`products/[slug]/page.tsx` l.298), ingrédients seulement si renseignés (l.493), variantes seulement si `variants.length > 0` (l.440), avis approuvés avec moyenne seulement si des avis existent (l.301) ; catalogue : facettes dynamiques `f_<code>`, filtre marque, `new=1`. **Sections sans données = masquées** (rendu conditionnel), aucune donnée inventée affichée.
- **Back-office produit** — formulaires vendeur (`/vendor/produits`) et admin (`/admin/produits`) : marque (select sur table `brands` active), prix barré, ingrédients — présents depuis la Phase 2.
- **API variantes** — `GET/POST /api/vendor/produits/[id]/variantes` et `/api/admin/produits/[id]/variantes` : origine vérifiée, auth rôle, propriété produit, rate-limit, schéma Zod `productVariantSchema`.

## Ajout Phase 3 §3.3

- **UI variantes back-office** — `src/components/backoffice/variant-manager.tsx` : liste des variantes du produit en cours d'édition (nom, libellé de teinte, pastille hex réelle si renseignée, prix, stock), formulaire d'ajout (nom *, prix *, stock, teinte libellé + hex `#RRGGBB`) branché sur les routes API existantes (aucune nouvelle route, aucune écriture directe). Monté dans le formulaire d'édition vendeur (`endpointBase="/api/vendor/produits"`, `productId=editProductId`) et admin (`"/api/admin/produits"`, `productId=editing?.id`). Messages d'erreur API affichés tels quels (ex. SKU dupliqué, table indisponible si migration non appliquée).
- **Vérification :** `npm run typecheck` PASS ; `eslint` sur les 3 fichiers touchés PASS.

## Écarts restants (honnêtes)

1. **Pas de suppression/édition de variante en UI** : aucune route DELETE/PATCH n'existe côté API — non inventée dans ce chantier (création + affichage seulement).
2. **Pas d'UI de modération d'avis** dans l'admin : `product_reviews` existe avec trigger d'achat vérifié et lecture publique des avis approuvés, mais aucun écran admin n'approuve/rejette un avis.
3. **Pas d'UI d'attribution d'attributs** (`product_attribute_values`) : les facettes catalogue lisent les données réelles ; l'attribution reste possible via seed/API uniquement.
4. **Aucune donnée cosmétique réelle** en base (inventaire, marques, attributs, variantes, ingrédients vérifiés, avis vérifiés, promotions) : tout reste conditionné aux données.
5. **Migration distante non appliquée** (interdite sans autorisation) : plan production non exécuté dans `docs/design/PRODUCTION_MIGRATION_PLAN.md` — état local/sandbox uniquement.
