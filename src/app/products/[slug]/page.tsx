import { createPublicServerSupabaseClient } from '@/lib/supabase/server';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import AddToCartButton from '@/components/add-to-cart-button';
import VariantPurchase from '@/components/variant-purchase';
import type { ProductVariant } from '@/types/database';
import ProductGallery from '@/components/product-gallery';
import Breadcrumbs from '@/components/breadcrumbs';
import Image from 'next/image';
import { Package } from 'lucide-react';
import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { formatPrice } from '@/lib/utils';
import { getAppUrl } from '@/lib/app-url';
import { buildProductJsonLd } from '@/lib/seo/product-jsonld';

export const revalidate = 60;
export const dynamicParams = true;

export async function generateStaticParams() {
  // In development, dynamic params are rendered on demand (`dynamicParams =
  // true`). Querying Supabase from the static-paths worker only adds a slow
  // network round-trip on every compile and can load a stale build chunk.
  if (process.env.NODE_ENV !== 'production') return [];

  try {
    const supabase = await createPublicServerSupabaseClient();
    const { data } = await supabase
      .from('products')
      .select('slug')
      .eq('status', 'active')
      .is('deleted_at', null)
      .not('slug', 'is', null)
      .limit(500);
    return (data || [])
      .filter((p) => Boolean(p.slug))
      .map((p) => ({ slug: String(p.slug) }));
  } catch {
    return [];
  }
}

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  selling_price: number | string;
  supplier_price: number | string | null;
  deposit_rate: number | string | null;
  deposit_amount: number | string;
  remaining_amount: number | string;
  stock: number | string;
  status: string;
  vendor_id: string | null;
  category_id: string | null;
  created_at: string | null;
  updated_at: string | null;
  // Cosmetic model (merged by the cached loader when the migration exists).
  brand_id?: string | null;
  compare_at_price?: number | string | null;
  ingredients?: string | null;
}

const PRODUCT_COLUMNS = [
  'id', 'name', 'slug', 'description', 'selling_price', 'supplier_price',
  'deposit_rate', 'deposit_amount', 'remaining_amount', 'stock', 'status',
  'vendor_id', 'category_id', 'created_at', 'updated_at',
].join(', ');

// Single product query shared by generateMetadata and the page. `unstable_cache`
// keeps the result for the route's revalidate window while the public Supabase
// client does not depend on request cookies.
async function loadProductBySlug(slug: string): Promise<ProductRow | null> {
  try {
    const supabase = await createPublicServerSupabaseClient();
    const { data } = await supabase
      .from('products')
      .select(PRODUCT_COLUMNS)
      .eq('slug', slug)
      .eq('status', 'active')
      .is('deleted_at', null)
      .single();
    if (!data) return null;
    const row = data as unknown as ProductRow;
    // Additive cosmetic columns (migration 20261212120000_cosmetic_catalog).
    // Best-effort second read: pre-migration the columns do not exist and the
    // row is returned without them (nothing is fabricated).
    try {
      const { data: cosmetic } = await supabase
        .from('products')
        .select('brand_id, compare_at_price, ingredients')
        .eq('id', row.id)
        .maybeSingle();
      if (cosmetic) Object.assign(row, cosmetic);
    } catch {
      // Columns absent (migration not applied): cosmetic fields stay undefined.
    }
    return row;
  } catch {
    return null;
  }
}

const getCachedProductBySlug = unstable_cache(loadProductBySlug, ['product-by-slug'], {
  revalidate: 60,
  tags: ['products'],
});

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  try {
    const { slug } = await params;
    const product = await getCachedProductBySlug(slug);

    if (!product) {
      return { title: 'Produit non trouvé' };
    }

    return {
      title: product.name,
      description: product.description?.substring(0, 160) || `${product.name} - Atémi`,
      alternates: { canonical: `${getAppUrl()}/products/${encodeURIComponent(slug)}` },
    };
  } catch {
    return { title: 'Produit' };
  }
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getCachedProductBySlug(slug);

  if (!product) {
    notFound();
  }

  let supabase: Awaited<ReturnType<typeof createPublicServerSupabaseClient>> | null = null;
  try {
    supabase = await createPublicServerSupabaseClient();
  } catch {
    notFound();
  }

  if (!supabase) notFound();
  const db = supabase;
  const vendorId = String(product.vendor_id || '');
  const categoryId = String(product.category_id || '');

  const mediaPromise = (async () => {
    try {
      const { data } = await db
        .from('product_images')
        .select('image_url, alt_text, media_type, sort_order, is_primary')
        .eq('product_id', String(product.id))
        .order('sort_order');
      return data || [];
    } catch {
      return [];
    }
  })();

  const vendorPromise = (async () => {
    if (!vendorId) return null;
    try {
      const { data } = await db
        .from('vendors')
        .select('id, name, city')
        .eq('id', vendorId)
        .single();
      return data;
    } catch {
      return null;
    }
  })();

  const categoryPromise = (async () => {
    if (!categoryId) return null;
    try {
      const { data } = await db
        .from('categories')
        .select('id, name, slug')
        .eq('id', categoryId)
        .single();
      return data;
    } catch {
      return null;
    }
  })();

  // --- Cosmetic model (best-effort): each fetch degrades to empty when the
  // additive migration is not applied yet. Nothing is fabricated.
  const cosmeticPromise = (async () => ({
    brand_id: product.brand_id ?? null,
    compare_at_price: product.compare_at_price != null ? Number(product.compare_at_price) : null,
    ingredients: product.ingredients ?? null,
  }))();

  const variantsPromise = (async (): Promise<ProductVariant[]> => {
    try {
      const { data, error } = await db
        .from('product_variants')
        .select('*')
        .eq('product_id', String(product.id))
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (error) return [];
      return (data || []) as ProductVariant[];
    } catch {
      return [];
    }
  })();

  const attributesPromise = (async (): Promise<Array<{ label: string; value: string }>> => {
    try {
      const { data: pav } = await db
        .from('product_attribute_values')
        .select('attribute_value_id')
        .eq('product_id', String(product.id));
      if (!pav || pav.length === 0) return [];
      const { data: values } = await db
        .from('attribute_values')
        .select('id, attribute_definition_id, label')
        .in('id', pav.map((r: { attribute_value_id: string }) => r.attribute_value_id));
      if (!values || values.length === 0) return [];
      const { data: defs } = await db
        .from('category_attributes')
        .select('id, label')
        .in('id', Array.from(new Set(values.map((v: { attribute_definition_id: string }) => v.attribute_definition_id))));
      const defLabels = new Map((defs || []).map((d: { id: string; label: string }) => [d.id, d.label]));
      return values.map((v: { attribute_definition_id: string; label: string }) => ({
        label: defLabels.get(v.attribute_definition_id) || 'Caractéristique',
        value: v.label,
      }));
    } catch {
      return [];
    }
  })();

  const reviewsPromise = (async () => {
    try {
      const { data, error } = await db
        .from('product_reviews')
        .select('id, rating, title, body, author_name, is_verified_purchase, created_at')
        .eq('product_id', String(product.id))
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) return [];
      return data || [];
    } catch {
      return [];
    }
  })();

  const deliveryZonesPromise = (async (): Promise<string[]> => {
    try {
      const { data: links } = await db
        .from('product_delivery_zones')
        .select('delivery_zone_id')
        .eq('product_id', String(product.id));
      if (!links || links.length === 0) return [];
      const { data: zones } = await db
        .from('delivery_zones')
        .select('city, zone_name, is_active')
        .in('id', links.map((l: { delivery_zone_id: string }) => l.delivery_zone_id));
      return (zones || [])
        .filter((z: { is_active: boolean }) => z.is_active)
        .map((z: { city: string; zone_name: string }) => `${z.city} — ${z.zone_name}`);
    } catch {
      return [];
    }
  })();

  const [mediaRows, vendor, category, cosmetic, variants, attributeLabels, reviews, zoneNames] = await Promise.all([
    mediaPromise,
    vendorPromise,
    categoryPromise,
    cosmeticPromise,
    variantsPromise,
    attributesPromise,
    reviewsPromise,
    deliveryZonesPromise,
  ]);

  let brandName: string | null = null;
  if (cosmetic?.brand_id) {
    try {
      const { data: brand } = await db.from('brands').select('name').eq('id', cosmetic.brand_id).maybeSingle();
      brandName = brand?.name || null;
    } catch {
      brandName = null;
    }
  }
  const compareAtPrice = cosmetic?.compare_at_price != null && Number(cosmetic.compare_at_price) > Number(product.selling_price || 0)
    ? Number(cosmetic.compare_at_price)
    : null;
  const reviewAverage = reviews.length > 0
    ? reviews.reduce((sum: number, r: { rating: number }) => sum + Number(r.rating), 0) / reviews.length
    : null;

  const images = mediaRows
    .filter(m => m.media_type === 'image')
    .sort((a, b) => {
      if (a.is_primary && !b.is_primary) return -1;
      if (!a.is_primary && b.is_primary) return 1;
      return a.sort_order - b.sort_order;
    });

  const video = mediaRows.find(m => m.media_type === 'video');

  const productName = String(product.name || '');
  const productDescription = product.description ? String(product.description) : '';
  const productSellingPrice = Number(product.selling_price || 0);
  const productDepositRate = Number(product.deposit_rate || 0);
  const productDepositAmount = Number(product.deposit_amount || 0);
  const productRemainingAmount = Number(product.remaining_amount || 0);
  const productStock = Number(product.stock || 0);

  const categorySlug = category?.slug || '';
  const primaryImageUrl = images[0]?.image_url || '/images/placeholders/product.svg';

  const productForCart = {
    product_id: String(product.id),
    name: productName,
    slug: String(product.slug || ''),
    image: images[0]?.image_url || null,
    selling_price: productSellingPrice,
    supplier_price: Number(product.supplier_price || 0),
    deposit_rate: productDepositRate,
    deposit_amount: productDepositAmount,
    remaining_amount: productRemainingAmount,
    quantity: 1,
    stock: productStock,
    vendor_id: vendorId,
    vendor_name: vendor?.name || '',
  };

  return (
    <main className="min-h-screen bg-atemi-ivory">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            buildProductJsonLd({
              name: productName,
              description: productDescription,
              imageUrl: primaryImageUrl,
              price: productSellingPrice,
              stock: productStock,
              slug: String(product.slug || slug),
            })
          ),
        }}
      />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
        <Breadcrumbs
          items={[
            { label: 'Catalogue', href: '/products' },
            ...(category ? [{ label: category.name, href: `/products?category=${category.slug}` }] : []),
            { label: productName },
          ]}
        />

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-16">
          <div className="space-y-4">
          <div
            className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-atemi-sand shadow-atemi-card"
            style={{ viewTransitionName: `product-${String(product.slug || slug).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'item'}` } as React.CSSProperties}
          >
            <Image
              src={primaryImageUrl}
              alt={images[0]?.alt_text || (images.length > 0 ? productName : '')}
              fill
              unoptimized={primaryImageUrl.toLowerCase().endsWith('.svg')}
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
              priority
              fetchPriority="high"
            />
            </div>

            <ProductGallery images={images} videos={video ? [{ image_url: video.image_url, alt_text: video.alt_text }] : []} productName={productName} />
          </div>

          <div className="flex flex-col pt-1 lg:sticky lg:top-28 lg:self-start">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">
              {category?.name || 'Sélection Atémi'}
            </p>

            <h1 className="mb-3 font-atemiSerif text-3xl font-medium leading-tight text-atemi-charcoal sm:text-4xl lg:text-5xl">
              {productName}
            </h1>

            {vendor && (
              <p className="mb-6 text-sm text-atemi-muted">
                Proposé par <span className="font-medium text-atemi-charcoal">{vendor.name}</span>
                {vendor.city ? ` · ${vendor.city}` : ''}
              </p>
            )}

            {brandName && (
              <p className="mb-2 text-sm text-atemi-muted">
                Marque : <span className="font-medium text-atemi-charcoal">{brandName}</span>
              </p>
            )}

            <div className="mb-6 flex flex-wrap items-baseline gap-x-3 border-y border-atemi-sand py-5">
              <span className="text-2xl font-semibold tracking-tight text-atemi-charcoal sm:text-3xl">
                {formatPrice(productSellingPrice)}
              </span>
              {compareAtPrice && (
                <span className="text-base text-atemi-muted line-through" aria-label={`Prix avant réduction : ${formatPrice(compareAtPrice)}`}>
                  {formatPrice(compareAtPrice)}
                </span>
              )}
            </div>

            <div className="mb-6">
              {productStock > 0 ? (
                <span className="inline-flex items-center rounded-atemi-pill bg-atemi-status-success-surface px-3 py-1 text-sm font-semibold text-atemi-status-success">
                  En stock ({productStock} disponible{productStock > 1 ? 's' : ''})
                </span>
              ) : (
                <span className="inline-flex items-center rounded-atemi-pill bg-atemi-status-error-surface px-3 py-1 text-sm font-semibold text-atemi-status-error">
                  Rupture de stock
                </span>
              )}
            </div>

            {productDescription && (
              <div className="prose prose-sm mb-8 whitespace-pre-line text-atemi-muted">
                {productDescription}
              </div>
            )}

            <div className="mt-2">
              {variants.length > 0 ? (
                <VariantPurchase
                  base={{
                    product_id: productForCart.product_id,
                    name: productForCart.name,
                    slug: productForCart.slug,
                    image: productForCart.image,
                    supplier_price: productForCart.supplier_price,
                    deposit_rate: productForCart.deposit_rate,
                    vendor_id: productForCart.vendor_id,
                    vendor_name: productForCart.vendor_name,
                  }}
                  variants={variants}
                />
              ) : productStock > 0 ? (
                <AddToCartButton product={productForCart} />
              ) : (
                <button
                  disabled
                  className="min-h-12 w-full cursor-not-allowed rounded-atemi-pill bg-atemi-sand px-6 py-3 font-semibold text-atemi-muted"
                >
                  Indisponible
                </button>
              )}
            </div>

            <div className="mt-5 border-t border-atemi-sand pt-4 text-sm leading-6 text-atemi-muted">
              <p>Le prix affiché est payable en totalité lors du paiement.</p>
              <p className="mt-1">Les options de paiement et de réception sont précisées avant la validation de la commande.</p>
              <ul className="mt-3 space-y-1.5" aria-label="Informations avant l’achat">
                <li>Stock affiché depuis la fiche produit.</li>
                <li>Frais de livraison calculés selon la destination.</li>
                <li>Détails du vendeur indiqués sur cette page lorsqu’ils sont disponibles.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Cosmetic details: rendered only when real data exists. */}
        {attributeLabels.length > 0 && (
          <section aria-labelledby="product-attributes-title" className="atemi-scroll-reveal mt-12 rounded-[1.5rem] border border-atemi-sand bg-white p-6 shadow-atemi-card">
            <h2 id="product-attributes-title" className="mb-4 font-atemiSerif text-xl text-atemi-charcoal">Caractéristiques</h2>
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {attributeLabels.map((attr, i) => (
                <div key={`${attr.label}-${i}`} className="flex items-baseline justify-between gap-4 border-b border-atemi-sand/70 pb-2">
                  <dt className="text-sm text-atemi-muted">{attr.label}</dt>
                  <dd className="text-sm font-medium text-atemi-charcoal">{attr.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {cosmetic?.ingredients && (
          <section aria-labelledby="product-ingredients-title" className="mt-8 rounded-[1.5rem] border border-atemi-sand bg-white p-6 shadow-atemi-card">
            <h2 id="product-ingredients-title" className="mb-3 font-atemiSerif text-xl text-atemi-charcoal">Ingrédients</h2>
            <p className="whitespace-pre-line text-sm leading-6 text-atemi-muted">{cosmetic.ingredients}</p>
          </section>
        )}

        {zoneNames.length > 0 && (
          <section aria-labelledby="product-delivery-title" className="mt-8 rounded-[1.5rem] border border-atemi-sand bg-white p-6 shadow-atemi-card">
            <h2 id="product-delivery-title" className="mb-3 font-atemiSerif text-xl text-atemi-charcoal">Livraison possible vers</h2>
            <ul className="space-y-1.5 text-sm text-atemi-muted">
              {zoneNames.map((zone) => (
                <li key={zone}>{zone}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-5 text-atemi-muted">
              Les frais exacts sont calculés au paiement selon votre adresse.
            </p>
          </section>
        )}

        {reviews.length > 0 && reviewAverage !== null && (
          <section aria-labelledby="product-reviews-title" className="atemi-scroll-reveal mt-8 rounded-[1.5rem] border border-atemi-sand bg-white p-6 shadow-atemi-card">
            <div className="mb-4 flex flex-wrap items-baseline gap-x-3">
              <h2 id="product-reviews-title" className="font-atemiSerif text-xl text-atemi-charcoal">Avis clients</h2>
              <span className="text-sm font-semibold text-atemi-charcoal">
                {reviewAverage.toFixed(1).replace('.', ',')} / 5
              </span>
              <span className="text-sm text-atemi-muted">({reviews.length} avis approuvé{reviews.length > 1 ? 's' : ''})</span>
            </div>
            <ul className="divide-y divide-atemi-sand/70">
              {reviews.map((review: { id: string; rating: number; title: string | null; body: string | null; author_name: string | null; is_verified_purchase: boolean }) => (
                <li key={review.id} className="py-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-atemi-charcoal" aria-label={`Note : ${review.rating} sur 5`}>
                      {'★'.repeat(Number(review.rating))}{'☆'.repeat(5 - Number(review.rating))}
                    </span>
                    {review.is_verified_purchase && (
                      <span className="rounded-atemi-pill bg-atemi-status-success-surface px-2 py-0.5 text-[11px] font-semibold text-atemi-status-success">
                        Achat vérifié
                      </span>
                    )}
                    {review.author_name && <span className="text-sm text-atemi-muted">{review.author_name}</span>}
                  </div>
                  {review.title && <p className="mt-1.5 text-sm font-medium text-atemi-charcoal">{review.title}</p>}
                  {review.body && <p className="mt-1 text-sm leading-6 text-atemi-muted">{review.body}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Similar products */}
        <SimilarProducts
          currentProductId={String(product.id)}
          categoryId={String(product.category_id)}
          currentSlug={String(product.slug)}
        />
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Similar products (server component)
// ---------------------------------------------------------------------------

async function SimilarProducts({
  currentProductId,
  categoryId,
  currentSlug,
}: {
  currentProductId: string;
  categoryId: string;
  currentSlug: string;
}) {
  if (!categoryId) return null;

  let similarProducts: Array<{ id: string; name: string; slug: string; selling_price: number; deposit_rate: number; image_url: string | null }> = [];

  try {
    const supabase = await createPublicServerSupabaseClient();
    const { data: products } = await supabase
      .from('products')
      .select('id, name, slug, selling_price, deposit_rate')
      .eq('category_id', categoryId)
      .eq('status', 'active')
      .neq('id', currentProductId)
      .limit(4);

    if (products && products.length > 0) {
      const ids = products.map(p => p.id);
      const { data: images } = await supabase
        .from('product_images')
        .select('product_id, image_url')
        .eq('is_primary', true)
        .eq('media_type', 'image')
        .in('product_id', ids);

      const imageMap = new Map<string, string>();
      for (const img of images || []) {
        imageMap.set(img.product_id, img.image_url);
      }

      similarProducts = products.map(p => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        selling_price: p.selling_price,
        deposit_rate: p.deposit_rate,
        image_url: imageMap.get(p.id) || null,
      }));
    }
  } catch {
    // ignore
  }

  if (similarProducts.length === 0) return null;

  return (
    <section className="mt-12">
      <h2 className="mb-6 font-atemiDisplay text-xl font-bold text-atemi-charcoal">Produits similaires</h2>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
        {similarProducts.map((p) => (
          <Link
            key={p.id}
            href={`/products/${p.slug}`}
            className="group block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2"
          >
            <div className="relative mb-3 aspect-[4/5] overflow-hidden bg-atemi-sand">
              {p.image_url ? (
                <Image
                  src={p.image_url}
                  alt={p.image_url ? p.name : ''}
                  fill
                  sizes="(max-width: 639px) calc(50vw - 1rem), 25vw"
                  className="object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              ) : (
                <div className="flex size-full items-center justify-center text-atemi-muted">
                  <Package className="size-8" />
                </div>
              )}
            </div>
            <div className="px-0.5">
              <h3 className="mb-1 line-clamp-2 font-atemiSerif text-base font-medium text-atemi-charcoal transition-colors group-hover:text-atemi-terracotta-text">{p.name}</h3>
              <p className="text-sm font-semibold text-atemi-charcoal">{formatPrice(p.selling_price)}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
