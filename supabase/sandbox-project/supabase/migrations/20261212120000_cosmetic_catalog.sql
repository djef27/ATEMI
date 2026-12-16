-- ============================================================================
-- COSMETIC CATALOG MODEL (Phase 2, additive only)
-- Marques, attributs par catégorie, variantes (teinte/longueur/texture/densité/
-- dentelle/contenance, stock et prix propres), prix barré réel, ingrédients
-- optionnels, avis structurés (achat vérifié par trigger), zones de livraison
-- par produit.
--
-- Additif strict : aucune colonne/tables existante modifiée ou supprimée hors
-- ajouts nullables. Aucune donnée inventée : toutes les nouvelles valeurs sont
-- NULL ou vides tant qu'un vendeur/admin ne les saisit pas.
-- NON APPLIQUÉE en production : application = autorisation explicite requise
-- (voir docs/design/PRODUCTION_MIGRATION_PLAN.md). Validée localement sur
-- PostgreSQL éphémère (voir docs/audit/BEAUTY_REDESIGN_PHASE2_REPORT.md).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Marques
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.brands (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL,
  description text,
  logo_url    text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brands_name_uniq UNIQUE (name),
  CONSTRAINT brands_slug_uniq UNIQUE (slug),
  CONSTRAINT brands_name_not_blank CHECK (length(trim(name)) > 0)
);

-- ----------------------------------------------------------------------------
-- 2. Produits : marque, prix barré réel, ingrédients optionnels
-- ----------------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS compare_at_price integer,
  ADD COLUMN IF NOT EXISTS ingredients text;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_compare_at_price_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_compare_at_price_check
  CHECK (compare_at_price IS NULL OR compare_at_price >= 0);

CREATE INDEX IF NOT EXISTS products_brand_idx ON public.products (brand_id)
  WHERE brand_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. Attributs dynamiques par catégorie + valeurs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.category_attributes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id  uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  code         text NOT NULL,
  label        text NOT NULL,
  kind         text NOT NULL DEFAULT 'select'
                 CHECK (kind IN ('select', 'boolean', 'number')),
  is_filterable boolean NOT NULL DEFAULT true,
  sort_order   integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT category_attributes_code_uniq UNIQUE (category_id, code),
  CONSTRAINT category_attributes_code_not_blank CHECK (length(trim(code)) > 0)
);

CREATE TABLE IF NOT EXISTS public.attribute_values (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attribute_definition_id uuid NOT NULL REFERENCES public.category_attributes(id) ON DELETE CASCADE,
  code                 text NOT NULL,
  label                text NOT NULL,
  sort_order           integer NOT NULL DEFAULT 0,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attribute_values_code_uniq UNIQUE (attribute_definition_id, code),
  CONSTRAINT attribute_values_code_not_blank CHECK (length(trim(code)) > 0)
);

CREATE TABLE IF NOT EXISTS public.product_attribute_values (
  product_id         uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  attribute_value_id uuid NOT NULL REFERENCES public.attribute_values(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, attribute_value_id)
);

CREATE INDEX IF NOT EXISTS pav_value_idx
  ON public.product_attribute_values (attribute_value_id);
CREATE INDEX IF NOT EXISTS pav_product_idx
  ON public.product_attribute_values (product_id);

-- ----------------------------------------------------------------------------
-- 4. Variantes : teinte, longueur, texture, densité, dentelle, contenance,
--    stock et prix propres. Le prix produit reste le prix de référence tant
--    que la commande n'accepte pas de variante (limite documentée Phase 2).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_variants (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id       uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku              text,
  name             text NOT NULL,
  shade_label      text,
  shade_hex        text CHECK (shade_hex IS NULL OR shade_hex ~ '^#[0-9a-fA-F]{6}$'),
  length_label     text,
  texture_label    text,
  density_label    text,
  lace_type_label  text,
  capacity_label   text,
  selling_price    integer NOT NULL CHECK (selling_price >= 0),
  compare_at_price integer CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  stock            integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active        boolean NOT NULL DEFAULT true,
  sort_order       integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_variants_name_not_blank CHECK (length(trim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS product_variants_sku_uniq
  ON public.product_variants (product_id, sku)
  WHERE sku IS NOT NULL AND sku <> '';
CREATE INDEX IF NOT EXISTS product_variants_product_idx
  ON public.product_variants (product_id, sort_order);

-- ----------------------------------------------------------------------------
-- 5. Avis structurés : achat vérifié calculé par trigger (jamais par le client)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_reviews (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id         uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  order_id           uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_id        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name        text,
  rating             integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title              text,
  body               text CHECK (body IS NULL OR length(body) <= 2000),
  is_verified_purchase boolean NOT NULL DEFAULT false,
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_reviews_product_status_idx
  ON public.product_reviews (product_id, status, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_review_verified_purchase()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
BEGIN
  NEW.is_verified_purchase := false;
  IF NEW.order_id IS NOT NULL AND auth.uid() IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.orders o
      INNER JOIN public.order_items oi ON oi.order_id = o.id
      WHERE o.id = NEW.order_id
        AND o.customer_id = auth.uid()
        AND oi.product_id = NEW.product_id
        AND o.status NOT IN ('cancelled', 'failed', 'pending_payment')
    ) THEN
      NEW.is_verified_purchase := true;
    END IF;
  END IF;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION public.set_review_verified_purchase() FROM PUBLIC;

DROP TRIGGER IF EXISTS product_reviews_verified_trg ON public.product_reviews;
CREATE TRIGGER product_reviews_verified_trg
  BEFORE INSERT OR UPDATE OF product_id, order_id ON public.product_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_review_verified_purchase();

-- ----------------------------------------------------------------------------
-- 6. Zones d'éligibilité de livraison par produit
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_delivery_zones (
  product_id      uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  delivery_zone_id uuid NOT NULL REFERENCES public.delivery_zones(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, delivery_zone_id)
);

CREATE INDEX IF NOT EXISTS pd_zones_product_idx
  ON public.product_delivery_zones (product_id);

-- ----------------------------------------------------------------------------
-- 7. RLS stricte
-- ----------------------------------------------------------------------------
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attribute_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_attribute_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_delivery_zones ENABLE ROW LEVEL SECURITY;

-- brands : lecture publique des marques actives, écriture admin.
DROP POLICY IF EXISTS brands_public_read ON public.brands;
CREATE POLICY brands_public_read ON public.brands
  FOR SELECT TO anon, authenticated USING (is_active = true);
DROP POLICY IF EXISTS brands_admin_write ON public.brands;
CREATE POLICY brands_admin_write ON public.brands
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- définitions/valeurs d'attributs : lecture publique, écriture admin.
DROP POLICY IF EXISTS category_attributes_public_read ON public.category_attributes;
CREATE POLICY category_attributes_public_read ON public.category_attributes
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS category_attributes_admin_write ON public.category_attributes;
CREATE POLICY category_attributes_admin_write ON public.category_attributes
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS attribute_values_public_read ON public.attribute_values;
CREATE POLICY attribute_values_public_read ON public.attribute_values
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS attribute_values_admin_write ON public.attribute_values;
CREATE POLICY attribute_values_admin_write ON public.attribute_values
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- valeurs produit : lecture publique, écriture admin ou vendeur propriétaire.
DROP POLICY IF EXISTS pav_public_read ON public.product_attribute_values;
CREATE POLICY pav_public_read ON public.product_attribute_values
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS pav_owner_write ON public.product_attribute_values;
CREATE POLICY pav_owner_write ON public.product_attribute_values
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  );

-- variantes : lecture publique si actives et produit public, sinon propriétaire.
DROP POLICY IF EXISTS product_variants_public_read ON public.product_variants;
CREATE POLICY product_variants_public_read ON public.product_variants
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.status = 'active' AND p.deleted_at IS NULL
    )
  );
DROP POLICY IF EXISTS product_variants_owner_read ON public.product_variants;
CREATE POLICY product_variants_owner_read ON public.product_variants
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  );
DROP POLICY IF EXISTS product_variants_owner_write ON public.product_variants;
CREATE POLICY product_variants_owner_write ON public.product_variants
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  );

-- avis : lecture publique des approuvés, vendeur propriétaire tout statut pour
-- ses produits, insertion par l'auteur authentifié uniquement, modération admin.
DROP POLICY IF EXISTS product_reviews_public_read ON public.product_reviews;
CREATE POLICY product_reviews_public_read ON public.product_reviews
  FOR SELECT TO anon, authenticated USING (status = 'approved');
DROP POLICY IF EXISTS product_reviews_owner_read ON public.product_reviews;
CREATE POLICY product_reviews_owner_read ON public.product_reviews
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR customer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  );
DROP POLICY IF EXISTS product_reviews_author_insert ON public.product_reviews;
CREATE POLICY product_reviews_author_insert ON public.product_reviews
  FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid() AND status = 'pending');
DROP POLICY IF EXISTS product_reviews_admin_write ON public.product_reviews;
CREATE POLICY product_reviews_admin_write ON public.product_reviews
  FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS product_reviews_admin_delete ON public.product_reviews;
CREATE POLICY product_reviews_admin_delete ON public.product_reviews
  FOR DELETE TO authenticated USING (public.is_admin());

-- zones par produit : lecture publique, écriture admin/vendeur propriétaire.
DROP POLICY IF EXISTS pd_zones_public_read ON public.product_delivery_zones;
CREATE POLICY pd_zones_public_read ON public.product_delivery_zones
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS pd_zones_owner_write ON public.product_delivery_zones;
CREATE POLICY pd_zones_owner_write ON public.product_delivery_zones
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND p.vendor_id = public.get_my_vendor_id()
    )
  );

-- ----------------------------------------------------------------------------
-- 8. updated_at helpers (brands / variantes / avis)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_cosmetic_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = 'public'
AS $fn$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION public.touch_cosmetic_updated_at() FROM PUBLIC;

DROP TRIGGER IF EXISTS brands_touch_trg ON public.brands;
CREATE TRIGGER brands_touch_trg BEFORE UPDATE ON public.brands
  FOR EACH ROW EXECUTE FUNCTION public.touch_cosmetic_updated_at();
DROP TRIGGER IF EXISTS product_variants_touch_trg ON public.product_variants;
CREATE TRIGGER product_variants_touch_trg BEFORE UPDATE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.touch_cosmetic_updated_at();
DROP TRIGGER IF EXISTS product_reviews_touch_trg ON public.product_reviews;
CREATE TRIGGER product_reviews_touch_trg BEFORE UPDATE ON public.product_reviews
  FOR EACH ROW EXECUTE FUNCTION public.touch_cosmetic_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Privilèges tables (la RLS reste l'autorité ; les GRANT ci-dessous ne font
--    qu'exposer les tables aux rôles API, comme les tables existantes)
-- ----------------------------------------------------------------------------
GRANT SELECT ON public.brands, public.category_attributes, public.attribute_values,
  public.product_attribute_values, public.product_variants, public.product_reviews,
  public.product_delivery_zones TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.brands, public.category_attributes,
  public.attribute_values, public.product_attribute_values, public.product_variants,
  public.product_reviews, public.product_delivery_zones TO authenticated;
