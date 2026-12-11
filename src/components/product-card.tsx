import Image from 'next/image';
import Link from 'next/link';
import { GENERIC_PRODUCT_IMAGE } from '@/lib/category-imagery';
import { formatPrice } from '@/lib/utils';
import type { PublicProduct } from '@/types';
import QuickViewModal from './quick-view-modal';

interface ProductCardProps {
  product: PublicProduct;
}

export default function ProductCard({ product }: ProductCardProps) {
  const imageUrl = (product as PublicProduct & { image_url?: string | null }).image_url || null;
  const resolvedImage = imageUrl || GENERIC_PRODUCT_IMAGE;

  return (
    <article className="group relative min-w-0">
      <Link
        href={`/products/${product.slug}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-atemi-forest"
      >
        <div className="relative mb-3 aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-atemi-sand shadow-atemi-card">
          <Image
            src={resolvedImage}
            alt=""
            fill
            unoptimized={resolvedImage.toLowerCase().endsWith('.svg')}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
          {product.stock <= 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-atemi-charcoal/25">
              <span className="bg-atemi-ivory px-3 py-1.5 text-xs font-medium text-atemi-charcoal">
                Rupture de stock
              </span>
            </div>
          )}
        </div>

        <div className="px-0.5 pb-2">
          {product.category && (
            <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-atemi-muted">
              {product.category.name}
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
          <div className="mt-1.5">
            <span className="text-sm font-semibold text-atemi-charcoal sm:text-base">
              {formatPrice(product.selling_price)}
            </span>
          </div>
        </div>
      </Link>

      {/* Secondary action: outside the product link, with its own tab stop. */}
      <div className="absolute right-3 top-3 z-10">
        <QuickViewModal product={{ ...product, image_url: imageUrl }} />
      </div>
    </article>
  );
}