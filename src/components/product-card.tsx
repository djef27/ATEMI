import Image from 'next/image';
import Link from 'next/link';
import { GENERIC_PRODUCT_IMAGE } from '@/lib/category-imagery';
import { formatPrice } from '@/lib/utils';
import type { PublicProduct } from '@/types';
import QuickViewModal from './quick-view-modal';

interface ProductCardProps {
  product: PublicProduct;
  /** Grid position for the short staggered entrance (capped in CSS). */
  index?: number;
  /** Eager/high-priority main image (catalogue first card = LCP candidate). */
  priority?: boolean;
}

export function sharedImageName(slug: string): string {
  return `product-${slug.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'item'}`;
}

export default function ProductCard({ product, index = 0, priority = false }: ProductCardProps) {
  const imageUrl = (product as PublicProduct & { image_url?: string | null }).image_url || null;
  const resolvedImage = imageUrl || GENERIC_PRODUCT_IMAGE;
  const hoverImage = product.hover_image_url && product.hover_image_url !== resolvedImage ? product.hover_image_url : null;
  const compareAt = product.compare_at_price && product.compare_at_price > product.selling_price ? product.compare_at_price : null;

  return (
    <article
      className="atemi-card-in group relative min-w-0"
      style={{ '--atemi-card-index': index } as React.CSSProperties}
    >
      <Link
        href={`/products/${product.slug}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-atemi-forest"
      >
        <div
          className="relative mb-3 aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-atemi-sand shadow-atemi-card"
          style={{ viewTransitionName: sharedImageName(product.slug) } as React.CSSProperties}
        >
          <Image
            src={resolvedImage}
            alt=""
            fill
            priority={priority}
            fetchPriority={priority ? 'high' : undefined}
            unoptimized={resolvedImage.toLowerCase().endsWith('.svg')}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-700 group-hover:scale-[1.03] group-focus-within:scale-[1.03] motion-reduce:transition-none"
          />
          {hoverImage && (
            <Image
              src={hoverImage}
              alt=""
              fill
              aria-hidden="true"
              unoptimized={hoverImage.toLowerCase().endsWith('.svg')}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none"
            />
          )}
          {product.stock <= 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-atemi-charcoal/25">
              <span className="bg-atemi-ivory px-3 py-1.5 text-xs font-medium text-atemi-charcoal">
                Rupture de stock
              </span>
            </div>
          )}
          {compareAt && product.stock > 0 && (
            <span className="pointer-events-none absolute left-3 top-3 rounded-atemi-pill bg-atemi-ivory/95 px-2.5 py-1 text-[11px] font-semibold text-atemi-terracotta-text shadow-atemi-card">
              {formatPrice(compareAt)}
            </span>
          )}
        </div>

        <div className="px-0.5 pb-2">
          {product.category && (
            <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-atemi-muted">
              {product.category.name}
            </p>
          )}
          {product.brand_name && (
            <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-atemi-muted">
              {product.brand_name}
            </p>
          )}
          {product.vendor_name && (
            <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-atemi-terracotta-text">
              {product.vendor_name}
            </p>
          )}
          <h3 className="line-clamp-2 font-atemiSerif text-base font-medium text-atemi-charcoal transition-colors group-hover:text-atemi-terracotta-text sm:text-lg">
            {product.name}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-semibold text-atemi-charcoal sm:text-base">
              {formatPrice(product.selling_price)}
            </span>
            {compareAt && (
              <span className="text-xs text-atemi-muted line-through" aria-label={`Prix avant réduction : ${formatPrice(compareAt)}`}>
                {formatPrice(compareAt)}
              </span>
            )}
          </div>
        </div>
      </Link>

      {/* Secondary action: outside the product link, with its own tab stop.
          Revealed on hover AND keyboard focus (focus-within), always visible
          at reduced-motion / on touch via opacity fallback classes. */}
      <div className="absolute right-3 top-3 z-10 opacity-100 transition-[opacity,transform] duration-300 group-hover:-translate-y-0.5 group-focus-within:-translate-y-0.5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 motion-reduce:transition-none">
        <QuickViewModal product={{ ...product, image_url: imageUrl }} />
      </div>
    </article>
  );
}
