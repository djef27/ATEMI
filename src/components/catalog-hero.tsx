import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { formatPrice } from '@/lib/utils';
import { isEligibleFeaturedProduct } from '@/lib/catalog/featured';

interface CatalogFeaturedProduct {
  name: string;
  slug: string;
  selling_price: number;
  image_url?: string | null;
  category_slug?: string | null;
  stock?: number | null;
  featured?: boolean | null;
}

export default function CatalogHero({ featuredProduct }: { featuredProduct?: CatalogFeaturedProduct }) {
  // Phase 6 §3.1: the catalogue featured card follows the same eligibility
  // rules as the homepage (admin marker, beauty category, stock, image,
  // never DEMO). Ineligible or absent -> the card is simply not rendered.
  const eligibleFeatured =
    featuredProduct && isEligibleFeaturedProduct(featuredProduct) ? featuredProduct : undefined;
  return (
    <section className="relative isolate overflow-hidden border-y border-atemi-sand bg-atemi-sand/30">
      <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:min-h-[360px] lg:grid-cols-[1fr_.7fr] lg:gap-16 lg:py-16">
        <div className="relative z-10 max-w-2xl">
          <p className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-atemi-terracotta-text">
            <span aria-hidden="true" className="h-px w-8 bg-atemi-terracotta-text" />
            Le catalogue Atémi
          </p>
          <h1 className="font-atemiSerif text-4xl font-medium leading-[1.02] tracking-tight text-atemi-charcoal sm:text-6xl">
            Des pièces
            <span className="block italic text-atemi-terracotta-text">à découvrir.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-atemi-muted sm:text-base sm:leading-7">
            Perruques, extensions, soins, maquillage, parfums et accessoires proposés par des vendeurs indépendants.
          </p>
          <Link
            href="#products"
            className="group mt-6 inline-flex min-h-11 items-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2"
          >
            Parcourir les produits
            <ArrowDown className="size-4 transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        </div>
        {eligibleFeatured?.image_url && (
          <figure className="relative grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 lg:max-w-md lg:justify-self-end">
            <Link
              href={`/products/${eligibleFeatured.slug}`}
              className="group relative col-span-2 aspect-[16/9] overflow-hidden bg-atemi-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal"
              aria-label={`Découvrir ${eligibleFeatured.name}`}
            >
              <Image
                src={eligibleFeatured.image_url}
                alt={eligibleFeatured.name}
                fill
                priority
                sizes="(max-width: 1024px) 90vw, 35vw"
                className="object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            </Link>
            <figcaption className="min-w-0">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.16em] text-atemi-terracotta-text">À découvrir</span>
              <Link
                href={`/products/${eligibleFeatured.slug}`}
                className="line-clamp-1 font-atemiSerif text-base font-medium text-atemi-charcoal hover:text-atemi-terracotta-text"
              >
                {eligibleFeatured.name}
              </Link>
            </figcaption>
            <span className="shrink-0 text-sm font-semibold text-atemi-charcoal">{formatPrice(eligibleFeatured.selling_price)}</span>
            <ArrowUpRight className="absolute right-3 top-3 size-5 text-white drop-shadow" aria-hidden="true" />
          </figure>
        )}
      </div>
    </section>
  );
}
