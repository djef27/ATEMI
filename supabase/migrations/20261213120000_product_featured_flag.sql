-- Phase 6 §3.1: explicit admin "featured" marker for products.
-- Additive only (nullable-safe default false). NOT applied by the agent to
-- any shared/production database — apply via the production runbook after
-- backup + sandbox dry-run (docs/production/GO_LIVE_RUNBOOK.md).
-- Code tolerates the column's absence: without it, no product can be
-- eligible as "featured" and hero/catalogue featured blocks stay hidden.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS featured boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.products.featured IS
  'Phase 6: explicit admin marker for homepage/catalogue featured slots. '
  'Eligibility also requires an active beauty-category product with stock '
  'and a valid image (see src/lib/catalog/featured.ts).';

CREATE INDEX IF NOT EXISTS products_featured_idx
  ON public.products (featured) WHERE featured = true;
