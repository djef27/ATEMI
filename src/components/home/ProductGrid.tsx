import Link from 'next/link';
import type { HomeProduct } from '@/lib/supabase/queries';
import { formatPrice } from '@/lib/utils';
import ProductImage from './ProductImage';
import SectionHeader from './SectionHeader';
import { ScrollReveal } from './ScrollReveal';

interface ProductGridProps {
  tagline: string;
  title: string;
  products: HomeProduct[];
  viewAllHref?: string;
}

export default function ProductGrid({ tagline, title, products, viewAllHref }: ProductGridProps) {
  return (
    <section aria-labelledby={`product-grid-${title}`} className="relative overflow-hidden bg-atemi-ivory py-14 sm:py-20">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-atemi-sand" />
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal>
          <div className="flex items-end justify-between mb-8 sm:mb-12">
            <div id={`product-grid-${title}`}>
              <SectionHeader tagline={tagline} title={title} />
            </div>
            {viewAllHref && (
              <Link
                href={viewAllHref}
                className="hidden pb-1 text-sm font-semibold text-atemi-forest transition-colors hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest sm:inline-block"
              >
                Tout voir →
              </Link>
            )}
          </div>
        </ScrollReveal>

        {products.length > 0 ? (
          <>
            <p className="mb-3 flex items-center gap-2 text-xs font-medium text-atemi-muted sm:hidden">
              Faites glisser pour voir plus de produits
              <span aria-hidden="true">→</span>
            </p>
            <div
              role="region"
              aria-label="Sélection de produits — défilement horizontal"
              tabIndex={0}
              className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2 sm:overflow-visible sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-6 sm:snap-none"
            >
              {products.map((product, idx) => (
                <ScrollReveal key={product.id} delay={idx * 80}>
                  <Link
                    href={`/products/${product.slug}`}
                    className="group block snap-start shrink-0 w-[260px] sm:w-auto"
                  >
                    <div className="relative mb-3 aspect-[3/4] overflow-hidden rounded-atemi-lg border border-atemi-sand bg-atemi-sand shadow-atemi-card">
                      <ProductImage
                        src={product.image_url}
                        alt={product.name}
                        sizes="(max-width: 639px) 260px, (max-width: 1023px) 50vw, 25vw"
                        className="transition-transform duration-atemi-base group-hover:scale-[1.03] motion-reduce:transition-none"
                      />
                      {product.stock <= 0 && (
                        <span className="absolute left-3 top-3 rounded-atemi-pill bg-atemi-status-error-surface px-2.5 py-1 text-xs font-semibold text-atemi-status-error">
                          Épuisé
                        </span>
                      )}
                    </div>

                    <div className="px-1">
                      {product.vendor_name && (
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-atemi-muted">
                          {product.vendor_name}
                          {product.vendor_city && ` · ${product.vendor_city}`}
                        </p>
                      )}
                      <h3 className="line-clamp-2 font-atemiDisplay text-sm font-semibold text-atemi-charcoal transition-colors group-hover:text-atemi-terracotta-text sm:text-base">
                        {product.name}
                      </h3>
                      <p className="mt-1 text-sm font-semibold text-atemi-charcoal">
                        {formatPrice(product.selling_price)}
                      </p>
                    </div>
                  </Link>
                </ScrollReveal>
              ))}
            </div>
          </>
        ) : (
          <div role="status" className="rounded-atemi-lg border border-atemi-sand bg-white px-6 py-10 text-center text-atemi-muted">
            <p className="font-medium text-atemi-charcoal">Cette sélection est momentanément indisponible.</p>
            <p className="mt-2 text-sm">Consultez le catalogue complet pour parcourir les produits disponibles.</p>
            {viewAllHref && (
              <Link
                href={viewAllHref}
                className="mt-5 inline-flex rounded-atemi-pill border border-atemi-forest px-5 py-3 text-sm font-semibold text-atemi-forest transition-colors hover:bg-atemi-forest hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2"
              >
                Consulter le catalogue
              </Link>
            )}
          </div>
        )}

        {viewAllHref && (
          <div className="mt-8 text-center sm:hidden">
            <Link
              href={viewAllHref}
              className="inline-flex min-h-11 items-center rounded-atemi-pill border border-atemi-forest px-6 py-3 text-sm font-semibold text-atemi-forest transition-colors hover:bg-atemi-forest hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2"
            >
              Tout voir →
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
