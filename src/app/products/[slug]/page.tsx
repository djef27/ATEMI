import { createPublicServerSupabaseClient } from '@/lib/supabase/server';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import AddToCartButton from '@/components/add-to-cart-button';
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
    return (data as ProductRow | null) ?? null;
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

  const [mediaRows, vendor, category] = await Promise.all([
    mediaPromise,
    vendorPromise,
    categoryPromise,
  ]);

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
          <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-atemi-sand shadow-atemi-card">
            <Image
              src={primaryImageUrl}
              alt={images[0]?.alt_text || (images.length > 0 ? productName : '')}
              fill
              unoptimized={primaryImageUrl.toLowerCase().endsWith('.svg')}
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
              priority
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

            <div className="mb-6 border-y border-atemi-sand py-5">
              <span className="text-2xl font-semibold tracking-tight text-atemi-charcoal sm:text-3xl">
                {formatPrice(productSellingPrice)}
              </span>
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
              {productStock > 0 ? (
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
