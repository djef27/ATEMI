import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { HomeProduct } from '@/lib/supabase/queries';
import { formatPrice } from '@/lib/utils';

export default function HeroSection({ featuredProduct }: { featuredProduct?: HomeProduct }) {
  const featuredImageUrl = featuredProduct?.image_url || '/images/placeholders/product.svg';

  return (
    <section className="relative isolate overflow-hidden bg-atemi-ivory">
      <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-full w-[42%] bg-atemi-sand/35" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:min-h-[650px] lg:grid-cols-[1fr_.95fr] lg:gap-16 lg:py-20">
        <div className="max-w-2xl py-4 lg:py-10">
          <p className="mb-5 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-atemi-terracotta-text">
            <span aria-hidden="true" className="h-px w-8 bg-atemi-terracotta" />
            African contemporary commerce
          </p>
          <h1 className="max-w-xl font-atemiSerif text-5xl font-medium leading-[0.98] tracking-tight text-atemi-charcoal sm:text-6xl lg:text-7xl">
            Le beau se
            <span className="block italic text-atemi-terracotta-text">découvre ici.</span>
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-atemi-muted sm:text-lg sm:leading-8">
            Mode, beauté et accessoires choisis auprès des vendeurs de la marketplace Atémi.
            Des créations à découvrir, au Bénin d’abord.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/products"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2"
            >
              Explorer la boutique
              <ArrowDownRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/comment-ca-marche"
              className="inline-flex min-h-12 items-center justify-center rounded-atemi-pill border border-atemi-charcoal/25 px-6 py-3 text-sm font-semibold text-atemi-charcoal transition-colors hover:border-atemi-charcoal hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta-text"
            >
              Comment ça marche
            </Link>
          </div>
        </div>

        <figure className="relative mx-auto w-full max-w-[520px] lg:ml-auto">
          <div className="relative aspect-[4/5] overflow-hidden bg-atemi-sand">
            <Image
              src={featuredImageUrl}
              alt={featuredProduct ? featuredProduct.name : ''}
              fill
              unoptimized={featuredImageUrl.toLowerCase().endsWith('.svg')}
              priority
              sizes="(max-width: 1024px) 90vw, 42vw"
              className="object-cover"
            />
          </div>
          {featuredProduct ? (
            <figcaption className="flex items-start justify-between gap-4 border-b border-atemi-sand py-4">
              <div className="min-w-0">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">
                  Sélection Atémi
                </p>
                <Link
                  href={`/products/${featuredProduct.slug}`}
                  className="line-clamp-2 font-atemiSerif text-lg font-medium text-atemi-charcoal hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal sm:text-xl"
                >
                  {featuredProduct.name}
                </Link>
                {featuredProduct.vendor_name && (
                  <p className="mt-1 text-sm text-atemi-muted">{featuredProduct.vendor_name}</p>
                )}
              </div>
              <span className="shrink-0 pt-1 text-sm font-semibold text-atemi-charcoal sm:text-base">
                {formatPrice(featuredProduct.selling_price)}
              </span>
            </figcaption>
          ) : (
            <figcaption className="border-b border-atemi-sand py-4 text-sm text-atemi-muted">
              <Link href="/products" className="inline-flex items-center gap-2 font-medium text-atemi-charcoal hover:text-atemi-terracotta-text">
                Découvrez le catalogue
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </figcaption>
          )}
        </figure>
      </div>
    </section>
  );
}
