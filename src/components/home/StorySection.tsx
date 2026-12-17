import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';
import { createPublicServerSupabaseClient } from '@/lib/supabase/server';

export default async function StorySection() {
  let vendorCount: number | null = null;
  let productCount: number | null = null;

  try {
    const supabase = await createPublicServerSupabaseClient();
    const [vendorsResult, productsResult] = await Promise.all([
      supabase.from('vendors').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'active').is('deleted_at', null),
    ]);
    if (vendorsResult.count != null && vendorsResult.count > 0) vendorCount = vendorsResult.count;
    if (productsResult.count != null && productsResult.count > 0) productCount = productsResult.count;
  } catch {
    // Hide unavailable metrics rather than showing illustrative totals.
  }

  return (
    <section className="relative overflow-hidden border-y border-atemi-sand bg-white py-16 sm:py-24">
      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
        <ScrollReveal>
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">Notre histoire</p>
            <h2 className="font-atemiSerif text-3xl font-medium leading-tight tracking-tight text-atemi-charcoal sm:text-4xl">
              Une boutique pensée autour de votre beauté.
            </h2>
            <p className="mt-5 max-w-xl leading-7 text-atemi-muted">
              Atémi réunit des créateurs et vendeurs indépendants. Les paiements et les livraisons
              dépendent du pays, de la zone et des options réellement disponibles.
            </p>
            {(vendorCount !== null || productCount !== null) && (
              <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-4 border-t border-atemi-sand pt-6">
                {vendorCount !== null && (
                  <div>
                    <dt className="font-atemiSerif text-2xl font-medium text-atemi-charcoal">{vendorCount}</dt>
                    <dd className="text-sm text-atemi-muted">vendeurs actifs</dd>
                  </div>
                )}
                {productCount !== null && (
                  <div>
                    <dt className="font-atemiSerif text-2xl font-medium text-atemi-charcoal">{productCount}</dt>
                    <dd className="text-sm text-atemi-muted">produits publiés</dd>
                  </div>
                )}
              </dl>
            )}
            <Link
              href="/a-propos"
              className="mt-7 inline-flex min-h-11 items-center gap-2 border-b border-atemi-charcoal px-1 py-2.5 text-sm font-semibold text-atemi-charcoal transition-colors hover:border-atemi-terracotta-text hover:text-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2"
            >
              En savoir plus
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={150}>
          <div className="relative flex min-h-[320px] flex-col justify-between overflow-hidden rounded-[1.25rem] bg-atemi-sand p-7 shadow-atemi-card sm:min-h-[380px] sm:p-10">
            {/* Licensed ambiance image (Pexels, see docs/design/IMAGE_LICENSES.md) */}
            <Image
              src="/images/ambiance/story-ritual.webp"
              alt="Rituel de soin capillaire dans un bac de lavage"
              fill
              sizes="(max-width: 1024px) 92vw, 44vw"
              className="object-cover"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-atemi-charcoal/70 via-atemi-charcoal/25 to-transparent" />
            <div className="relative">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-atemi-ivory/90">ATÉMI</p>
              <p className="mt-12 max-w-sm font-atemiSerif text-3xl font-medium leading-tight text-white sm:text-4xl">
                Des créations à découvrir.
                <span className="block italic text-atemi-ivory/90">Des vendeurs à rencontrer.</span>
              </p>
            </div>
            <p className="relative mt-8 text-sm text-atemi-ivory/90">Des produits, des vendeurs, des choix éclairés.</p>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
