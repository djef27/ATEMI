import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { HomeProduct } from '@/lib/supabase/queries';
import { isEligibleFeaturedProduct } from '@/lib/catalog/featured';
import { formatPrice } from '@/lib/utils';

export default function HeroSection({ featuredProduct }: { featuredProduct?: HomeProduct }) {
  // Phase 6 §3.1: the hero image is ALWAYS the licensed static ambiance
  // visual (local file, no Supabase round-trip on the LCP element). A
  // featured product only fills the text card below it, and only when it
  // passes every eligibility condition (admin marker, beauty category,
  // stock, valid image, never DEMO) — re-checked here as defense in depth.
  const heroImageUrl = '/images/ambiance/hero-ritual.webp';
  const eligibleFeatured =
    featuredProduct && isEligibleFeaturedProduct(featuredProduct) ? featuredProduct : undefined;

  return (
    <section className="relative isolate overflow-hidden bg-atemi-ivory">
      {/* Liquid light replaces the generic side rectangle; decoration remains lightweight. */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 size-[34rem] rounded-full border border-atemi-terracotta/20" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-24 w-full bg-gradient-to-t from-atemi-sand/30 to-transparent" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-18 lg:min-h-[720px] lg:grid-cols-[1.02fr_.98fr] lg:gap-16 lg:py-24">
        <div className="max-w-2xl py-4 lg:py-10">
          <p className="cosmetic-kicker">Sélection de vendeurs indépendants</p>

          <h1 className="max-w-xl font-atemiSerif text-5xl font-medium leading-[1.02] tracking-tight text-atemi-charcoal sm:text-6xl lg:text-[4.5rem]">
            <span className="atemi-hero-line">Votre beauté,</span>
            <span className="atemi-hero-line atemi-hero-line-delay italic text-atemi-terracotta-text">bien composée.</span>
          </h1>

          <p className="mt-6 max-w-lg text-base leading-7 text-atemi-muted sm:text-lg sm:leading-8">
            Perruques, extensions et soins capillaires, maquillage, soins du visage et du corps,
            parfums et accessoires — une sélection de vendeurs indépendants, avec les informations
            de chaque produit avant l’achat.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/products"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-7 py-3 text-sm font-semibold text-atemi-ivory transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2 motion-reduce:transition-none"
            >
              Découvrir les créations
              <ArrowDownRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/products?sort=new"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-atemi-pill border border-atemi-charcoal/25 px-7 py-3 text-sm font-semibold text-atemi-charcoal transition-[transform,background-color,border-color] hover:-translate-y-0.5 hover:border-atemi-charcoal hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta-text motion-reduce:transition-none"
            >
              Nouveautés
            </Link>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-atemi-sand pt-6 text-xs text-atemi-muted">
            <span>Informations produit vérifiées</span>
            <span>Paiement affiché avant validation</span>
            <span>Livraison selon votre zone</span>
          </div>
        </div>

        <figure className="atemi-hero-parallax group relative mx-auto w-full max-w-[560px] lg:ml-auto">
          <div className="absolute -left-4 -top-4 hidden size-24 border border-atemi-terracotta/30 sm:block" aria-hidden="true" />
          <div className="absolute -bottom-4 -right-4 hidden size-32 rounded-[2rem] bg-atemi-sand/50 sm:block" aria-hidden="true" />

          <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-atemi-sand shadow-atemi-overlay">
            <Image
              src={heroImageUrl}
              alt="Portrait ambiance — rituel de beauté"
              fill
              priority
              fetchPriority="high"
              sizes="(max-width: 1024px) 92vw, 44vw"
              className="object-cover transition-transform duration-700 group-hover:scale-[1.02] motion-reduce:transition-none"
            />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-atemi-charcoal/45 to-transparent" aria-hidden="true" />
          </div>

          {eligibleFeatured ? (
            <figcaption className="relative -mt-12 mx-4 rounded-[1.25rem] border border-atemi-sand bg-atemi-ivory/95 px-4 py-4 shadow-atemi-card backdrop-blur-sm sm:mx-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">
                    Sélection Atémi
                  </p>
                  <Link
                    href={`/products/${eligibleFeatured.slug}`}
                    className="line-clamp-2 font-atemiSerif text-lg font-medium text-atemi-charcoal hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal sm:text-xl"
                  >
                    {eligibleFeatured.name}
                  </Link>
                  {eligibleFeatured.vendor_name && (
                    <p className="mt-1 text-sm text-atemi-muted">{eligibleFeatured.vendor_name}</p>
                  )}
                </div>
                <span className="shrink-0 pt-1 text-sm font-semibold text-atemi-charcoal sm:text-base">
                  {formatPrice(eligibleFeatured.selling_price)}
                </span>
              </div>
            </figcaption>
          ) : (
            <figcaption className="relative -mt-12 mx-4 rounded-[1.25rem] border border-atemi-sand bg-atemi-ivory px-4 py-4 text-sm text-atemi-muted shadow-atemi-card sm:mx-6">
              <Link href="/products" className="inline-flex items-center gap-2 font-medium text-atemi-charcoal hover:text-atemi-terracotta-text">
                Consulter le catalogue complet
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </figcaption>
          )}
        </figure>
      </div>
    </section>
  );
}