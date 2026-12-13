import { createServerSupabaseClient } from '@/lib/supabase/server';
import ProductCard from '@/components/product-card';
import SearchBar from '@/components/search-bar';
import SortSelect from '@/components/sort-select';
import MobileFilterBar from '@/components/mobile-filter-bar';
import Breadcrumbs from '@/components/breadcrumbs';
import CatalogHero from '@/components/catalog-hero';
import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import type { PublicProduct } from '@/types';
import { getAppUrl } from '@/lib/app-url';
import { fetchSalesCounts } from '@/lib/catalog/sales-ranking';
import { isEligibleFeaturedProduct } from '@/lib/catalog/featured';

export const metadata: Metadata = {
  title: 'Catalogue',
  description:
    'Parcourez la boutique : perruques, extensions, soins, maquillage, parfums et accessoires proposés par des vendeurs indépendants.',
  // Filtres, tri et pagination ne créent pas de pages canoniques distinctes :
  // toutes les variantes pointent vers l'URL stable du catalogue.
  alternates: { canonical: `${getAppUrl()}/products` },
};

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

interface FacetDefinition {
  defId: string;
  code: string;
  label: string;
  values: Array<{ id: string; label: string; count: number; selected: boolean }>;
}

function escapeSearchTerm(term: string): string {
  return term
    .replace(/[\\%_]/g, (char) => `\\${char}`)
    .replace(/[,()]/g, ' ')
    .trim();
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const resolvedSearchParams = await searchParams;
  const paramStr = (key: string): string => {
    const v = resolvedSearchParams[key];
    return typeof v === 'string' ? v.trim() : '';
  };
  const searchQuery = paramStr('q');
  const categorySlug = paramStr('category');
  const sortParam = paramStr('sort');
  const availabilityParam = paramStr('availability') === 'in-stock' ? 'in-stock' : '';
  const newParam = paramStr('new') === '1' ? '1' : '';
  const brandParam = paramStr('brand');
  // Dynamic cosmetic facets: f_<code>=<valueId,valueId> (see CosmeticFacets below).
  const facetParams = new Map<string, string[]>();
  for (const [key, value] of Object.entries(resolvedSearchParams)) {
    if (!key.startsWith('f_') || typeof value !== 'string') continue;
    const ids = value.split(',').map((v) => v.trim()).filter((v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
    if (ids.length > 0) facetParams.set(key.slice(2), ids.slice(0, 20));
  }
  const requestedPage = Number.parseInt(paramStr('page') || '1', 10);
  const pageSize = 24;
  const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / (pageSize + 1));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= maxPage
    ? requestedPage
    : 1;
  const rangeStart = (page - 1) * pageSize;
  const rangeEnd = rangeStart + pageSize;

  let supabase: Awaited<ReturnType<typeof createServerSupabaseClient>> | null = null;

  try {
    supabase = await createServerSupabaseClient();
  } catch {
    return (
      <main className="min-h-screen bg-atemi-ivory">
        <CatalogHero />
        <div className="mx-auto max-w-4xl px-4 py-16 text-center text-atemi-charcoal">
          <h1 className="mb-3 font-atemiDisplay text-3xl font-bold">Catalogue indisponible</h1>
          <p className="text-base text-atemi-muted">
            La configuration Supabase est inactive ou absente. Ajoutez l&apos;URL et les clés du projet actif pour réactiver le catalogue.
          </p>
        </div>
      </main>
    );
  }

  const categoriesPromise = (async () => {
    try {
      return await supabase
        .from('categories')
        .select('id, name, slug')
        .eq('is_active', true)
        .order('name');
    } catch {
      return { data: null, error: null };
    }
  })();

  // Probe for the additive cosmetic columns (pre-migration they do not exist;
  // probing keeps the main catalogue query untouched in that case).
  // Phase 4 §4.3: probe and active-category lookup are independent — run them
  // concurrently (was sequential), and reuse the category id for the main
  // query instead of looking it up a second time.
  let cosmeticColumnsAvailable = false;
  let brandIdParam = '';
  let activeCategoryId: string | null = null;
  let categoryLookupDone = false;
  try {
    const probeP = Promise.resolve(supabase.from('products').select('brand_id').limit(1)).catch(() => ({ error: new Error('probe failed') }));
    const activeCatP = categorySlug
      ? Promise.resolve(supabase.from('categories').select('id').eq('slug', categorySlug).eq('is_active', true).single()).catch(() => ({ data: null }))
      : Promise.resolve({ data: null });
    const [probe, activeCatRes] = await Promise.all([probeP, activeCatP]);
    if (activeCatRes && 'data' in activeCatRes && activeCatRes.data) {
      activeCategoryId = (activeCatRes.data as { id: string }).id;
    }
    categoryLookupDone = true;
    if (!probe.error) {
      cosmeticColumnsAvailable = true;
      if (brandParam) {
        const { data: brandRow } = await supabase.from('brands').select('id').eq('slug', brandParam).maybeSingle();
        brandIdParam = brandRow?.id || '';
        if (!brandRow) cosmeticColumnsAvailable = false;
      }
    }
  } catch {
    cosmeticColumnsAvailable = false;
  }

  // Phase 6 §3.1: featured column probe (same additive pattern). Until the
  // migration is applied, no product is eligible for the featured slot.
  let featuredAvailable = false;
  try {
    const featuredProbe = await supabase.from('products').select('featured').limit(1);
    featuredAvailable = !featuredProbe.error;
  } catch {
    featuredAvailable = false;
  }

  // --- Cosmetic facets (best-effort: hidden entirely until the additive
  // migration is applied and real attribute data exists). Counts are computed
  // over active products in the current category scope (before attribute
  // selection), capped queries; no facet is ever fabricated.
  const facets: FacetDefinition[] = [];
  let facetProductIds: string[] | null = null;
  try {
    const activeCat = activeCategoryId ? { id: activeCategoryId } : null;
    let defsQuery = supabase
      .from('category_attributes')
      .select('id, code, label, sort_order')
      .eq('is_filterable', true)
      .order('sort_order');
    if (activeCat?.id) defsQuery = defsQuery.eq('category_id', activeCat.id);
    const { data: defs, error: defsError } = await defsQuery.limit(12);
    if (!defsError && defs && defs.length > 0) {
      const defIds = defs.map((d: { id: string }) => d.id);
      // Phase 4 §4.3: attribute values and scope ids are independent — parallel.
      const valuesP = Promise.resolve(
        supabase
          .from('attribute_values')
          .select('id, attribute_definition_id, label, sort_order')
          .in('attribute_definition_id', defIds)
          .order('sort_order')
      ).catch(() => ({ data: null, error: null }));
      let scopeQuery = supabase.from('products').select('id').eq('status', 'active').limit(5000);
      if (activeCat?.id) scopeQuery = scopeQuery.eq('category_id', activeCat.id);
      const scopeP = Promise.resolve(scopeQuery).catch(() => ({ data: null }));
      const [valuesRes, scopeRes] = await Promise.all([valuesP, scopeP]);
      const values = valuesRes.data;
      const scopeRows = scopeRes.data;
      const scopeIds = (scopeRows || []).map((r: { id: string }) => r.id);
      const { data: pavRows } = scopeIds.length
        ? await supabase.from('product_attribute_values').select('product_id, attribute_value_id').in('product_id', scopeIds)
        : { data: [] };
      const countByValue = new Map<string, number>();
      const productsByValue = new Map<string, Set<string>>();
      for (const row of pavRows || []) {
        countByValue.set(row.attribute_value_id, (countByValue.get(row.attribute_value_id) || 0) + 1);
        if (!productsByValue.has(row.attribute_value_id)) productsByValue.set(row.attribute_value_id, new Set());
        productsByValue.get(row.attribute_value_id)?.add(row.product_id);
      }
      // AND across selected attributes, OR within one attribute.
      let intersection: Set<string> | null = null;
      for (const def of defs) {
        const selected = facetParams.get(def.code) || [];
        if (selected.length === 0) continue;
        const union: Set<string> = new Set();
        for (const vid of selected) productsByValue.get(vid)?.forEach((pid) => union.add(pid));
        intersection = intersection ? new Set([...intersection].filter((pid: string) => union.has(pid))) : union;
      }
      facetProductIds = intersection ? [...intersection] : null;
      for (const def of defs) {
        const defValues = (values || [])
          .filter((v: { attribute_definition_id: string }) => v.attribute_definition_id === def.id)
          .map((v: { id: string; label: string }) => ({
            id: v.id,
            label: v.label,
            count: countByValue.get(v.id) || 0,
            selected: (facetParams.get(def.code) || []).includes(v.id),
          }))
          .filter((v: { count: number }) => v.count > 0);
        if (defValues.length > 0) {
          facets.push({ defId: def.id, code: def.code, label: def.label, values: defValues });
        }
      }
    }
  } catch {
    // Cosmetic tables absent (pre-migration): facets simply stay hidden.
  }

  let products: Array<{
    id: string;
    name: string;
    slug: string;
    selling_price: number;
    supplier_price: number | null;
    deposit_rate: number | null;
    deposit_amount: number;
    remaining_amount: number;
    stock: number;
    status: string;
    vendor_id: string;
    category_id: string;
  }> = [];
  let queryError = false;
  let categoryNotFound = false;
  let hasNextPage = false;

  try {
    let query = supabase
      .from('products')
      .select('id, name, slug, selling_price, supplier_price, deposit_rate, deposit_amount, remaining_amount, stock, status, vendor_id, category_id, created_at')
      .eq('status', 'active');

    if (searchQuery) {
      const searchTerms = searchQuery
        .split(/\s+/)
        .map(escapeSearchTerm)
        .filter(Boolean)
        .slice(0, 5);
      if (searchTerms.length > 0) {
        const conditions = searchTerms.flatMap((term: string) => [
          `name.ilike.%${term}%`,
          `description.ilike.%${term}%`,
          `slug.ilike.%${term}%`,
        ]);
        query = query.or(conditions.join(','));
      }
    }

    if (availabilityParam === 'in-stock') {
      query = query.gt('stock', 0);
    }

    if (newParam === '1') {
      // « Nouveautés » = produits créés sur les 30 derniers jours (donnée réelle).
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      query = query.gte('created_at', since);
    }

    if (brandParam && cosmeticColumnsAvailable && brandIdParam) {
      query = query.eq('brand_id', brandIdParam);
    }

    if (facetProductIds !== null) {
      query = facetProductIds.length > 0
        ? query.in('id', facetProductIds)
        : query.eq('id', '00000000-0000-0000-0000-000000000000');
    }

    if (categorySlug) {
      // Phase 4 §4.3: reuse the parallel category lookup above when it
      // completed; fall back to a dedicated query only if it did not run.
      if (categoryLookupDone) {
        if (activeCategoryId) {
          query = query.eq('category_id', activeCategoryId);
        } else {
          categoryNotFound = true;
        }
      } else {
        const { data: cat } = await supabase
          .from('categories')
          .select('id')
          .eq('slug', categorySlug)
          .eq('is_active', true)
          .single();

        if (cat) {
          query = query.eq('category_id', cat.id);
        } else {
          categoryNotFound = true;
        }
      }
    }

    if (!categoryNotFound) {
      let ascending = false;
      let sortColumn = 'created_at';

      switch (sortParam) {
        case 'price_asc':
          sortColumn = 'selling_price';
          ascending = true;
          break;
        case 'price_desc':
          sortColumn = 'selling_price';
          ascending = false;
          break;
        case 'name':
          sortColumn = 'name';
          ascending = true;
          break;
        case 'best': {
          const { data: allProducts, error: fetchErr } = await query;
          if (!fetchErr && allProducts && allProducts.length > 0) {
            // UX-35 : agrégat SQL via product_sales_counts (migration
            // 20261201100000, non appliquée) avec repli sur le comptage
            // order_items si la fonction n'existe pas encore en base.
            const productIds = allProducts.map(p => p.id);
            const counts = await fetchSalesCounts(supabase, productIds);
            products = [...allProducts].sort((a, b) => {
              const ca = counts.get(a.id) || 0;
              const cb = counts.get(b.id) || 0;
              if (cb !== ca) return cb - ca;
              return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
            });
            hasNextPage = products.length > rangeEnd;
            products = products.slice(rangeStart, rangeEnd);
          }
          break;
        }
        case 'new':
        default:
          sortColumn = 'created_at';
          ascending = false;
          break;
      }

      if (sortParam !== 'best') {
        const { data, error } = await query
          .order(sortColumn, { ascending })
          .range(rangeStart, rangeEnd);

        if (error) {
          queryError = true;
        } else {
          const pageProducts = data || [];
          hasNextPage = pageProducts.length > pageSize;
          products = pageProducts.slice(0, pageSize);
        }
      }
    }
  } catch {
    queryError = true;
  }

  // Fetch categories alongside product data to avoid adding another round trip.
  let categories: Array<{ id: string; name: string; slug: string }> = [];
  const { data: cats } = await categoriesPromise;
  categories = cats || [];

  const productIds = products.map(p => p.id);

  const primaryImages = new Map<string, string>();
  const vendorIds = Array.from(new Set(products.map(p => p.vendor_id).filter(Boolean)));
  const vendorMap = new Map<string, string>();
  const categoryIds = Array.from(new Set(products.map(p => p.category_id).filter(Boolean)));
  const categoryMap = new Map<string, { id: string; name: string; slug: string }>();

  const loadMedia = async () => {
    if (productIds.length === 0) return null;
    try {
      const { data } = await supabase
        .from('product_images')
        .select('product_id, image_url, is_primary, sort_order, media_type')
        .eq('media_type', 'image')
        .in('product_id', productIds);
      return data;
    } catch {
      return null;
    }
  };
  const loadVendors = async () => {
    if (vendorIds.length === 0) return null;
    try {
      const { data } = await supabase.from('vendors').select('id, name').in('id', vendorIds);
      return data;
    } catch {
      return null;
    }
  };
  const loadCategories = async () => {
    if (categoryIds.length === 0) return null;
    try {
      const { data } = await supabase
        .from('categories')
        .select('id, name, slug')
        .in('id', categoryIds);
      return data;
    } catch {
      return null;
    }
  };
  const loadCosmeticOverlay = async () => {
    const overlay = new Map<string, { brand_name: string | null; compare_at_price: number | null }>();
    if (!cosmeticColumnsAvailable || productIds.length === 0) return overlay;
    try {
      const { data: cosmeticRows, error: cosmeticError } = await supabase
        .from('products')
        .select('id, brand_id, compare_at_price')
        .in('id', productIds);
      if (!cosmeticError && cosmeticRows) {
        const brandIds = Array.from(new Set(cosmeticRows.map((r: { brand_id: string | null }) => r.brand_id).filter(Boolean))) as string[];
        const brandNames = new Map<string, string>();
        if (brandIds.length > 0) {
          const { data: brandRows } = await supabase.from('brands').select('id, name').in('id', brandIds);
          for (const b of brandRows || []) brandNames.set(b.id, b.name);
        }
        for (const row of cosmeticRows) {
          overlay.set(String(row.id), {
            brand_name: row.brand_id ? brandNames.get(row.brand_id) || null : null,
            compare_at_price: row.compare_at_price != null ? Number(row.compare_at_price) : null,
          });
        }
      }
    } catch {
      // Pre-migration: overlay stays empty, cards render as before.
    }
    return overlay;
  };
  // Phase 5 §4.1: cosmetic overlay depends only on productIds (known) — run
  // it concurrently with media/vendors/categories instead of after them.
  const [mediaRows, vendorRows, categoryRows, cosmeticByProduct] = await Promise.all([
    loadMedia(),
    loadVendors(),
    loadCategories(),
    loadCosmeticOverlay(),
  ]);

  const hoverImages = new Map<string, string>();
  if (mediaRows) {
    const grouped = new Map<string, Array<{ product_id: string; image_url: string; is_primary: boolean; sort_order: number }>>();
    for (const row of mediaRows) {
      if (row.media_type !== 'image') continue;
      const list = grouped.get(row.product_id) || [];
      list.push(row);
      grouped.set(row.product_id, list);
    }
    for (const [pid, rows] of Array.from(grouped.entries())) {
      const sorted = rows.sort((a, b) => {
        if (a.is_primary && !b.is_primary) return -1;
        if (!a.is_primary && b.is_primary) return 1;
        return a.sort_order - b.sort_order;
      });
      primaryImages.set(pid, sorted[0].image_url);
      if (sorted[1]) hoverImages.set(pid, sorted[1].image_url);
    }
  }

  for (const vendor of vendorRows || []) {
    vendorMap.set(vendor.id, vendor.name);
  }
  for (const category of categoryRows || []) {
    categoryMap.set(category.id, {
      id: category.id,
      name: category.name,
      slug: category.slug,
    });
  }

  const formattedProducts: PublicProduct[] = products.map((p) => ({
    id: String(p.id),
    vendor_id: String(p.vendor_id),
    category_id: p.category_id || '',
    name: String(p.name),
    slug: String(p.slug),
    description: null,
    selling_price: Number(p.selling_price),
    supplier_price: Number(p.supplier_price || 0),
    deposit_rate: Number(p.deposit_rate ?? 50),
    deposit_amount: Number(p.deposit_amount),
    remaining_amount: Number(p.remaining_amount),
    stock: Number(p.stock),
    status: 'active' as const,
    deleted_at: null,
    created_at: '',
    updated_at: '',
    category: categoryMap.get(p.category_id) || undefined,
    vendor_name: vendorMap.get(p.vendor_id) || undefined,
    brand_name: cosmeticByProduct.get(String(p.id))?.brand_name ?? null,
    compare_at_price: cosmeticByProduct.get(String(p.id))?.compare_at_price ?? null,
    image_url: primaryImages.get(String(p.id)) || null,
    hover_image_url: hoverImages.get(String(p.id)) || null,
  }));

  const featuredFlags = new Map<string, boolean>();
  if (featuredAvailable && productIds.length > 0) {
    try {
      const { data: featuredRows } = await supabase.from('products').select('id, featured').in('id', productIds);
      for (const row of featuredRows || []) featuredFlags.set(row.id, Boolean(row.featured));
    } catch {
      // Flags unavailable: nothing is eligible (safe side).
    }
  }

  const catalogFeatured = products
    .map((p) => ({
      name: String(p.name),
      slug: String(p.slug),
      selling_price: Number(p.selling_price),
      image_url: primaryImages.get(String(p.id)) || null,
      category_slug: categoryMap.get(p.category_id)?.slug ?? null,
      stock: Number(p.stock),
      featured: featuredFlags.get(String(p.id)) ?? false,
    }))
    .find(isEligibleFeaturedProduct);

  const activeCategory = categories.find(c => c.slug === categorySlug);
  const pageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (searchQuery) params.set('q', searchQuery);
    if (categorySlug) params.set('category', categorySlug);
    if (sortParam) params.set('sort', sortParam);
    if (availabilityParam) params.set('availability', availabilityParam);
    if (newParam) params.set('new', newParam);
    if (brandParam) params.set('brand', brandParam);
    for (const [code, ids] of facetParams) params.set(`f_${code}`, ids.join(','));
    if (targetPage > 1) params.set('page', String(targetPage));
    const queryString = params.toString();
    return queryString ? `/products?${queryString}` : '/products';
  };

  const facetHref = (code: string, valueId: string) => {
    const params = new URLSearchParams();
    if (searchQuery) params.set('q', searchQuery);
    if (categorySlug) params.set('category', categorySlug);
    if (sortParam) params.set('sort', sortParam);
    if (availabilityParam) params.set('availability', availabilityParam);
    if (newParam) params.set('new', newParam);
    if (brandParam) params.set('brand', brandParam);
    for (const [c, ids] of facetParams) {
      const next = c === code ? ids.filter((id) => id !== valueId) : ids;
      if (next.length > 0) params.set(`f_${c}`, next.join(','));
    }
    const current = facetParams.get(code) || [];
    if (!current.includes(valueId)) {
      const next = [...current, valueId];
      params.set(`f_${code}`, next.join(','));
    }
    const qs = params.toString();
    return qs ? `/products?${qs}` : '/products';
  };

  const facetBlock = facets.length > 0 ? (
    <div className="mb-7 grid gap-5 rounded-atemi-lg border border-atemi-sand bg-white/60 p-4 sm:grid-cols-2 lg:grid-cols-3 lg:p-5">
      {facets.map((facet) => (
        <fieldset key={facet.defId}>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-atemi-charcoal">
            {facet.label}
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {facet.values.map((value) => (
              <Link
                key={value.id}
                href={facetHref(facet.code, value.id)}
                aria-pressed={value.selected}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-atemi-pill px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest ${
                  value.selected
                    ? 'bg-atemi-charcoal text-atemi-ivory'
                    : 'border border-atemi-sand bg-white text-atemi-charcoal hover:bg-atemi-ivory'
                }`}
              >
                {value.label}
                <span className={value.selected ? 'text-atemi-ivory/70' : 'text-atemi-muted'}>({value.count})</span>
              </Link>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  ) : null;

  return (
    <main className="min-h-screen bg-atemi-ivory">
      <CatalogHero featuredProduct={catalogFeatured} />

      <div id="products" className="mx-auto max-w-7xl scroll-mt-24 px-3 py-8 sm:px-6 sm:py-12">
        <Breadcrumbs
          items={[
            { label: 'Catalogue' },
            ...(activeCategory ? [{ label: activeCategory.name }] : []),
          ]}
        />
        <p className="mb-4 text-sm text-atemi-muted sm:mb-5">
          {searchQuery
            ? `${formattedProducts.length} résultat${formattedProducts.length > 1 ? 's' : ''} pour « ${searchQuery} »`
            : formattedProducts.length > 0
              ? `${formattedProducts.length} produit${formattedProducts.length > 1 ? 's' : ''}`
              : ''}
        </p>

        <Suspense fallback={<div className="mb-6 h-14 animate-pulse rounded-atemi-md bg-atemi-sand" />}>
          <SearchBar />
        </Suspense>

        {/* Mobile: compact dropdowns */}
        {categories.length > 0 && (
          <div className="lg:hidden">
            <Suspense fallback={<div className="mb-4 h-11 animate-pulse rounded-atemi-md bg-atemi-sand" />}>
              <MobileFilterBar categories={categories} />
            </Suspense>
          </div>
        )}

        {/* Mobile: attribute facets in a native collapsible panel */}
        {facetBlock && (
          <details className="mb-4 lg:hidden">
            <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-atemi-pill border border-atemi-sand bg-white px-4 py-2 text-sm font-semibold text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest">
              Affiner par caractéristiques
            </summary>
            <div className="pt-3">{facetBlock}</div>
          </details>
        )}

        {/* Desktop: category pills + sort */}
        <div className="mb-7 hidden flex-wrap items-center justify-between gap-4 border-b border-atemi-sand pb-5 lg:flex">
          {categories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/products"
                className={`rounded-atemi-pill px-4 py-2 text-sm font-semibold transition-colors ${
                  !categorySlug
                    ? 'bg-atemi-charcoal text-white'
                    : 'border border-atemi-sand bg-transparent text-atemi-charcoal hover:bg-white'
                }`}
              >
                Tous
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/products?category=${cat.slug}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''}${sortParam ? `&sort=${sortParam}` : ''}${availabilityParam ? `&availability=${availabilityParam}` : ''}`}
                  className={`rounded-atemi-pill px-4 py-2 text-sm font-semibold transition-colors ${
                    categorySlug === cat.slug
                      ? 'bg-atemi-charcoal text-white'
                      : 'border border-atemi-sand bg-transparent text-atemi-charcoal hover:bg-white'
                  }`}
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={availabilityParam === 'in-stock'
                ? `/products${searchQuery || categorySlug || sortParam ? `?${new URLSearchParams({ ...(searchQuery ? { q: searchQuery } : {}), ...(categorySlug ? { category: categorySlug } : {}), ...(sortParam ? { sort: sortParam } : {}) }).toString()}` : ''}`
                : `/products?availability=in-stock${categorySlug ? `&category=${categorySlug}` : ''}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''}${sortParam ? `&sort=${sortParam}` : ''}`}
              aria-pressed={availabilityParam === 'in-stock'}
              className={`rounded-atemi-pill px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest ${
                availabilityParam === 'in-stock'
                  ? 'bg-atemi-terracotta text-white'
                  : 'border border-atemi-sand bg-transparent text-atemi-charcoal hover:bg-white'
              }`}
            >
              En stock
            </Link>
            <Link
              href={newParam === '1'
                ? `/products${searchQuery || categorySlug || sortParam || availabilityParam ? `?${new URLSearchParams({ ...(searchQuery ? { q: searchQuery } : {}), ...(categorySlug ? { category: categorySlug } : {}), ...(sortParam ? { sort: sortParam } : {}), ...(availabilityParam ? { availability: availabilityParam } : {}) }).toString()}` : ''}`
                : `/products?new=1${categorySlug ? `&category=${categorySlug}` : ''}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''}${sortParam ? `&sort=${sortParam}` : ''}${availabilityParam ? `&availability=${availabilityParam}` : ''}`}
              aria-pressed={newParam === '1'}
              className={`rounded-atemi-pill px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest ${
                newParam === '1'
                  ? 'bg-atemi-terracotta text-white'
                  : 'border border-atemi-sand bg-transparent text-atemi-charcoal hover:bg-white'
              }`}
            >
              Nouveautés (30 j)
            </Link>
            <Suspense fallback={<div className="h-9 w-40 animate-pulse rounded-atemi-md bg-atemi-sand" />}>
              <SortSelect />
            </Suspense>
          </div>
        </div>

        {/* Desktop: dynamic attribute facets (real data only; hidden pre-migration) */}
        <div className="hidden lg:block">{facetBlock}</div>

        <div className="mb-5 flex flex-wrap items-center gap-2 lg:hidden">
          <Link
            href={newParam === '1' ? '/products' : `/products?new=1${categorySlug ? `&category=${categorySlug}` : ''}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''}`}
            aria-pressed={newParam === '1'}
            className={`rounded-atemi-pill px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest ${newParam === '1' ? 'bg-atemi-terracotta text-white' : 'border border-atemi-sand bg-white text-atemi-charcoal'}`}
          >
            Nouveautés (30 j)
          </Link>
        </div>

        {queryError && (
          <div
            role="alert"
            className="mb-6 rounded-atemi-md border border-atemi-status-warning bg-atemi-status-warning-surface p-4 text-atemi-status-warning"
          >
            <p>Impossible de charger les produits. Veuillez réessayer plus tard.</p>
            <form action="/products" method="get" className="mt-3">
              {searchQuery && <input type="hidden" name="q" value={searchQuery} />}
              {categorySlug && <input type="hidden" name="category" value={categorySlug} />}
              {sortParam && <input type="hidden" name="sort" value={sortParam} />}
              {availabilityParam && <input type="hidden" name="availability" value={availabilityParam} />}
              {page > 1 && <input type="hidden" name="page" value={page} />}
              <button
                type="submit"
                className="rounded-atemi-pill border border-atemi-status-warning px-4 py-2 text-sm font-semibold transition-colors hover:bg-atemi-status-warning/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-status-warning"
              >
                Réessayer
              </button>
            </form>
          </div>
        )}

        {!queryError && formattedProducts.length === 0 && (
          <div role="status" aria-live="polite" className="text-center py-20">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-atemi-sand">
              <svg className="size-8 text-atemi-forest" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <h2 className="mb-2 font-atemiDisplay text-lg font-semibold text-atemi-charcoal">
              {searchQuery ? 'Aucun résultat' : 'Aucun produit disponible'}
            </h2>
            <p className="text-atemi-muted">
              {searchQuery
                ? 'Essayez avec d\'autres mots-clés ou parcourez les univers ci-dessous.'
                : 'Les produits seront bientôt disponibles.'}
            </p>
            {(searchQuery || categories.length > 0) && (
              <div className="mx-auto mt-6 flex max-w-xl flex-wrap items-center justify-center gap-2">
                {searchQuery && (
                  <Link
                    href="/products"
                    className="rounded-atemi-pill bg-atemi-charcoal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                  >
                    Tout le catalogue
                  </Link>
                )}
                {categories.slice(0, 6).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/products?category=${cat.slug}`}
                    className="rounded-atemi-pill border border-atemi-sand bg-white px-4 py-2 text-sm font-semibold text-atemi-charcoal transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {formattedProducts.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
            {formattedProducts.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} priority={index === 0} />
            ))}
          </div>
        )}

        {(page > 1 || hasNextPage) && (
          <nav aria-label="Pagination du catalogue" className="mt-8 flex items-center justify-center gap-4">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className="rounded-atemi-pill border border-atemi-sand bg-white px-4 py-2 text-sm font-semibold text-atemi-forest transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
              >
                Précédent
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm text-atemi-muted">Page {page}</span>
            {hasNextPage && (
              <Link
                href={pageHref(page + 1)}
                className="rounded-atemi-pill border border-atemi-sand bg-white px-4 py-2 text-sm font-semibold text-atemi-forest transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
              >
                Suivant
              </Link>
            )}
          </nav>
        )}
      </div>
    </main>
  );
}
