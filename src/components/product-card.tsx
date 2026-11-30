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
    <article className="group relative overflow-hidden rounded-atemi-lg border border-atemi-sand bg-white shadow-atemi-card transition-shadow duration-atemi-base hover:shadow-atemi-overlay motion-reduce:transition-none">
      <Link
        href={`/products/${product.slug}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-atemi-forest"
      >
        <div className="relative aspect-[3/4] overflow-hidden bg-atemi-sand">
          <Image
            src={resolvedImage}
            alt=""
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
          {product.stock <= 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50">
              <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-gray-900">
                Rupture de stock
              </span>
            </div>
          )}
        </div>

        <div className="p-4">
          {product.category && (
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-atemi-muted">
              {product.category.name}
            </p>
          )}
          {product.vendor_name && (
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-atemi-terracotta-text">
              {product.vendor_name}
            </p>
          )}
          <h3 className="line-clamp-2 font-atemiDisplay text-sm font-semibold text-atemi-charcoal transition-colors group-hover:text-atemi-terracotta-text sm:text-base">
            {product.name}
          </h3>
          <div className="mt-2">
            <span className="text-base font-bold text-atemi-charcoal sm:text-lg">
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