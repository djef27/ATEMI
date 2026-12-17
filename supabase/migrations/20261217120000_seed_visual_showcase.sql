-- ============================================================================
-- SEED VISUAL SHOWCASE (additive only, idempotent)
-- 3 catégories manquantes pour les visuels de la redesign (parfums,
-- maquillage, soins-du-corps) + 3 produits vitrine avec leur visuel local
-- (public/images/products/). Aucune ligne existante modifiée : les inserts
-- sont protégés par ON CONFLICT (slug) DO NOTHING / NOT EXISTS, et les
-- product_images des 3 produits vitrine sont réécrites à l'identique
-- (delete + insert) pour rester idempotents sans contrainte unique.
-- Vendeur dédié : les produits vitrine ne sont jamais attribués à un
-- vendeur existant de la base.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Catégories (sandbox + production : mêmes slugs de part et d'autre)
-- ----------------------------------------------------------------------------
INSERT INTO public.categories (name, slug, description, is_active) VALUES
  ('Parfums', 'parfums', 'Parfums et fragrances', true),
  ('Maquillage', 'maquillage', 'Maquillage et teint', true),
  ('Soins du corps', 'soins-du-corps', 'Hydratation et soins du corps', true)
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Vendeur vitrine dédié (profil absent : vendors.profile_id est nullable)
-- ----------------------------------------------------------------------------
INSERT INTO public.vendors (name, city, country, status)
SELECT 'Atémi', 'Cotonou', 'BJ', 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.vendors WHERE name = 'Atémi');

-- ----------------------------------------------------------------------------
-- 3. Produits vitrine (prix en FCFA, depot_rate 50 %)
-- ----------------------------------------------------------------------------
INSERT INTO public.products (
  vendor_id, category_id, name, slug, description,
  supplier_price, selling_price, deposit_rate, deposit_amount, remaining_amount,
  stock, status, featured
)
SELECT
  v.id,
  c.id,
  p.name,
  p.slug,
  p.description,
  p.selling_price,
  p.selling_price,
  50,
  p.selling_price / 2,
  p.selling_price - (p.selling_price / 2),
  10,
  'active',
  true
FROM (VALUES
  ('Sac à main en cuir', 'sac-a-main-en-cuir', 'sacs',
   'Sac à main en cuir souple, format quotidien avec bandoulière amovible.', 45000),
  ('Parfum oriental 50 ml', 'parfum-oriental-50ml', 'parfums',
   'Eau de parfum orientale 50 ml, sillage chaleureux et persistant.', 35000),
  ('Escarpins femme', 'escarpins-femme', 'chaussures',
   'Escarpins à talons fins, cuir verni, confort renforcé en bouture.', 30000)
) AS p(name, slug, category_slug, description, selling_price)
JOIN public.vendors v ON v.name = 'Atémi'
JOIN public.categories c ON c.slug = p.category_slug
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. Visuels produit (chemins locaux Next/Image, image primaire)
-- ----------------------------------------------------------------------------
DELETE FROM public.product_images
WHERE image_url IN (
  '/images/products/sac-a-main.webp',
  '/images/products/parfum.webp',
  '/images/products/chaussures-femme.webp'
);

INSERT INTO public.product_images (product_id, image_url, alt_text, sort_order, is_primary, media_type)
SELECT pr.id, i.image_url, pr.name, 0, true, 'image'
FROM public.products pr
JOIN (VALUES
  ('sac-a-main-en-cuir', '/images/products/sac-a-main.webp'),
  ('parfum-oriental-50ml', '/images/products/parfum.webp'),
  ('escarpins-femme', '/images/products/chaussures-femme.webp')
) AS i(product_slug, image_url) ON i.product_slug = pr.slug;
