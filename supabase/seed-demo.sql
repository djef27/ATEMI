-- ============================================================================
-- DEMO SEED — LOCAL / SANDBOX UNIQUEMENT. JAMAIS EN PRODUCTION.
-- Données 100 % fictives préfixées « DEMO », destinées uniquement à tester
-- visuellement les filtres dynamiques et les fiches produit.
-- Aucun produit réel, aucun avis réel, aucun ingrédient réel n'est créé ici
-- (ingredients reste NULL ; l'avis ci-dessous est marqué DEMO et non vérifié).
--
-- Application (base LOCALE uniquement, après `supabase start` ou Postgres
-- éphémère avec le schéma de base présent) :
--   psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/seed-demo.sql
-- Idempotent : rejouable sans doublon (ON CONFLICT DO NOTHING / clés fixes).
-- ============================================================================

DO $$
BEGIN
  IF current_database() ILIKE '%prod%' THEN
    RAISE EXCEPTION 'seed-demo refuse une base dont le nom contient prod. Local uniquement.';
  END IF;
END $$;

-- Vendeur démo (profil nul : compte de démonstration, non connectable)
INSERT INTO public.vendors (id, profile_id, name, status)
VALUES ('11111111-1111-4111-8111-111111111111', NULL, 'DEMO — Vendeur local', 'active')
ON CONFLICT (id) DO NOTHING;

-- Catégories démo
INSERT INTO public.categories (id, name, slug, is_active) VALUES
  ('22222222-2222-4222-8222-222222222222', 'DEMO — Perruques', 'demo-perruques', true),
  ('33333333-3333-4333-8333-333333333333', 'DEMO — Maquillage', 'demo-maquillage', true),
  ('44444444-4444-4444-8444-444444444444', 'DEMO — Soins', 'demo-soins', true)
ON CONFLICT (id) DO NOTHING;

-- Marques démo
INSERT INTO public.brands (id, name, slug, is_active) VALUES
  ('55555555-5555-4555-8555-555555555555', 'DEMO — Maison Alpha', 'demo-maison-alpha', true),
  ('66666666-6666-4666-8666-666666666666', 'DEMO — Studio Beta', 'demo-studio-beta', true)
ON CONFLICT (id) DO NOTHING;

-- Zone de livraison démo + éligibilité produit
INSERT INTO public.delivery_zones (id, city, zone_name, is_active)
VALUES ('77777777-7777-4777-8777-777777777777', 'DEMO-VILLE', 'DEMO — Zone centre', true)
ON CONFLICT (id) DO NOTHING;

-- Produits démo (ingrédients volontairement NULL : jamais inventés)
INSERT INTO public.products (
  id, vendor_id, category_id, brand_id, name, slug, description,
  selling_price, supplier_price, deposit_amount, remaining_amount,
  compare_at_price, ingredients, stock, status
) VALUES
  ('88888888-8888-4888-8888-888888888888',
   '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222',
   '55555555-5555-4555-8555-555555555555',
   'DEMO — Perruque lisse 40 cm', 'demo-perruque-lisse-40cm',
   'Produit de démonstration local. Aucune caractéristique réelle.',
   39000, 0, 0, 39000, 45000, NULL, 12, 'active'),
  ('99999999-9999-4999-8999-999999999999',
   '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333',
   '66666666-6666-4666-8666-666666666666',
   'DEMO — Rouge à lèvres teinte test', 'demo-rouge-teinte-test',
   'Produit de démonstration local. Aucune caractéristique réelle.',
   8500, 0, 0, 8500, NULL, NULL, 30, 'active'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444444',
   '55555555-5555-4555-8555-555555555555',
   'DEMO — Crème visage test', 'demo-creme-visage-test',
   'Produit de démonstration local. Aucune caractéristique réelle.',
   12000, 0, 0, 12000, 15000, NULL, 8, 'active')
ON CONFLICT (id) DO NOTHING;

-- Définitions d'attributs (perruques), valeurs
INSERT INTO public.category_attributes (id, category_id, code, label, kind, is_filterable, sort_order) VALUES
  ('b1111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'type', 'Type', 'select', true, 1),
  ('b2222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', 'longueur', 'Longueur', 'select', true, 2),
  ('b3333333-3333-4333-8333-333333333333', '22222222-2222-4222-8222-222222222222', 'texture', 'Texture', 'select', true, 3),
  ('b4444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222', 'dentelle', 'Type de dentelle', 'select', true, 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.attribute_values (id, attribute_definition_id, code, label, sort_order) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'b1111111-1111-4111-8111-111111111111', 'lisse', 'DEMO — Lisse', 1),
  ('c2222222-2222-4222-8222-222222222222', 'b2222222-2222-4222-8222-222222222222', '40cm', 'DEMO — 40 cm', 1),
  ('c3333333-3333-4333-8333-333333333333', 'b3333333-3333-4333-8333-333333333333', 'lisse-texture', 'DEMO — Texture lisse', 1),
  ('c4444444-4444-4444-8444-444444444444', 'b4444444-4444-4444-8444-444444444444', 'hd', 'DEMO — HD', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_attribute_values (product_id, attribute_value_id) VALUES
  ('88888888-8888-4888-8888-888888888888', 'c1111111-1111-4111-8111-111111111111'),
  ('88888888-8888-4888-8888-888888888888', 'c2222222-2222-4222-8222-222222222222'),
  ('88888888-8888-4888-8888-888888888888', 'c3333333-3333-4333-8333-333333333333'),
  ('88888888-8888-4888-8888-888888888888', 'c4444444-4444-4444-8444-444444444444')
ON CONFLICT DO NOTHING;

-- Variantes démo (prix = prix produit : l'intégration commande par variante
-- est une limite documentée, cf. rapport Phase 2)
INSERT INTO public.product_variants (
  id, product_id, sku, name, shade_label, shade_hex, length_label, texture_label,
  lace_type_label, selling_price, stock, sort_order
) VALUES
  ('d1111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888', 'DEMO-WIG-40',
   'DEMO — 40 cm', NULL, NULL, 'DEMO — 40 cm', 'DEMO — Lisse', 'DEMO — HD', 39000, 12, 1),
  ('d2222222-2222-4222-8222-222222222222', '99999999-9999-4999-8999-999999999999', 'DEMO-LIP-A',
   'DEMO — Teinte A', 'DEMO — Teinte A', '#B45A41', NULL, NULL, NULL, 8500, 20, 1),
  ('d3333333-3333-4333-8333-333333333333', '99999999-9999-4999-8999-999999999999', 'DEMO-LIP-B',
   'DEMO — Teinte B', 'DEMO — Teinte B', '#8A3B2E', NULL, NULL, NULL, 8500, 10, 2)
ON CONFLICT (id) DO NOTHING;

-- Éligibilité livraison démo
INSERT INTO public.product_delivery_zones (product_id, delivery_zone_id)
VALUES ('88888888-8888-4888-8888-888888888888', '77777777-7777-4777-8777-777777777777')
ON CONFLICT DO NOTHING;

-- Avis démo : marqué DEMO, non vérifié, approuvé pour l'affichage local uniquement
INSERT INTO public.product_reviews (
  id, product_id, author_name, rating, title, body, is_verified_purchase, status
) VALUES
  ('e1111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
   'DEMO — cliente test', 5, 'DEMO — avis de démonstration',
   'DEMO : texte fictif pour tester l’affichage local. Aucun avis réel.',
   false, 'approved')
ON CONFLICT (id) DO NOTHING;
