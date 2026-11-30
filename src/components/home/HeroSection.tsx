import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { HomeProduct } from '@/lib/supabase/queries';
import { formatPrice } from '@/lib/utils';

export default function HeroSection({ featuredProduct }: { featuredProduct?: HomeProduct }) {
  return (
    <section className="relative isolate overflow-hidden bg-atemi-forest text-atemi-ivory">
      <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-48 size-[34rem] rounded-full border border-atemi-ivory/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 left-1/4 size-[28rem] rounded-full bg-atemi-terracotta/10 blur-3xl" />

      <div className="relative mx-auto grid min-h-[620px] max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:min-h-[690px] lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:py-20">
        <div className="max-w-2xl">
          <p className="mb-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-atemi-terracotta">
            <span aria-hidden="true" className="h-px w-8 bg-atemi-terracotta" />
            African contemporary commerce
          </p>
          <h1 className="font-atemiDisplay text-4xl font-semibold leading-[1.04] tracking-tight text-atemi-ivory sm:text-6xl lg:text-7xl">
            Les créations d’Afrique,
            <span className="mt-2 block font-medium text-atemi-terracotta">à découvrir autrement.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-atemi-ivory/80 sm:text-lg sm:leading-8">
            Mode, beauté et accessoires proposés par les vendeurs de la marketplace Atémi.
            Découvrez les créations mises en avant au Bénin.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/products"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-atemi-pill bg-atemi-ivory px-6 py-3 text-sm font-semibold text-atemi-forest transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta focus-visible:ring-offset-2 focus-visible:ring-offset-atemi-forest"
            >
              Explorer la boutique
              <ArrowDownRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/comment-ca-marche"
              className="inline-flex min-h-12 items-center justify-center rounded-atemi-pill border border-atemi-ivory/35 px-6 py-3 text-sm font-semibold text-atemi-ivory transition-colors hover:border-atemi-ivory hover:bg-atemi-ivory/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta"
            >
              Comment ça marche
            </Link>
          </div>
        </div>

        <figure className="relative mx-auto w-full max-w-[470px] lg:ml-auto">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-atemi-ivory/20 bg-atemi-sand shadow-atemi-overlay">
            <Image
              src={featuredProduct?.image_url || '/images/placeholders/product.svg'}
              alt={featuredProduct ? featuredProduct.name : ''}
              fill
              priority
              sizes="(max-width: 1024px) 90vw, 42vw"
              className="object-cover"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-atemi-charcoal/85 via-transparent to-atemi-charcoal/5" />
            {featuredProduct ? (
              <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 text-white sm:p-7">
                <div className="min-w-0">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-atemi-ivory/75">
                    À découvrir
                  </p>
                  <Link
                    href={`/products/${featuredProduct.slug}`}
                    className="line-clamp-2 font-atemiDisplay text-lg font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta sm:text-xl"
                  >
                    {featuredProduct.name}
                  </Link>
                  {featuredProduct.vendor_name && (
                    <p className="mt-1 text-sm text-atemi-ivory/80">{featuredProduct.vendor_name}</p>
                  )}
                </div>
                <span className="shrink-0 rounded-atemi-pill bg-atemi-ivory px-3 py-2 text-xs font-semibold text-atemi-charcoal sm:text-sm">
                  {formatPrice(featuredProduct.selling_price)}
                </span>
              </figcaption>
            ) : (
              <figcaption className="absolute inset-x-0 bottom-0 p-5 text-sm text-atemi-charcoal sm:p-7">
                <span className="inline-flex items-center gap-2 rounded-atemi-pill bg-atemi-ivory/95 px-4 py-2 font-medium">
                  <span>Découvrez les produits du catalogue</span>
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </span>
              </figcaption>
            )}
          </div>
          <div aria-hidden="true" className="absolute -bottom-4 -left-4 -z-10 h-24 w-24 rounded-full border border-atemi-terracotta/70" />
        </figure>
      </div>
    </section>
  );
}
