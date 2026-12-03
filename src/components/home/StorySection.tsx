import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';
import { createPublicServerSupabaseClient } from '@/lib/supabase/server';

export default async function StorySection() {
  let vendorCount: number | null = null;
  let productCount: number | null = null;

  try {
    const supabase = await createPublicServerSupabaseClient();
    const [vendorsResult, productsResult] = await Promise.all([
      supabase.from('vendors').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'active').is('deleted_at', null),
    ]);
    if (vendorsResult.count != null && vendorsResult.count > 0) vendorCount = vendorsResult.count;
    if (productsResult.count != null && productsResult.count > 0) productCount = productsResult.count;
  } catch {
    // Hide unavailable metrics rather than showing illustrative totals.
  }

  return (
    <section className="relative overflow-hidden bg-atemi-sand/45 py-16 sm:py-24">
      <div aria-hidden="true" className="absolute -left-32 top-12 size-80 rounded-full border border-atemi-forest/10" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
        <ScrollReveal>
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">Notre histoire</p>
            <h2 className="font-atemiDisplay text-3xl font-semibold leading-tight tracking-tight text-atemi-charcoal sm:text-4xl">
              Une marketplace africaine, construite marché par marché.
            </h2>
            <p className="mt-5 max-w-xl leading-7 text-atemi-muted">
              Atémi met en lumière les créateurs et vendeurs d’Afrique. La boutique est ouverte au Bénin ;
              les paiements et les livraisons dépendent des zones et options réellement disponibles.
            </p>
            {(vendorCount !== null || productCount !== null) && (
              <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-4 border-t border-atemi-sand pt-6">
                {vendorCount !== null && (
                  <div>
                    <dt className="font-atemiDisplay text-2xl font-semibold text-atemi-forest">{vendorCount}</dt>
                    <dd className="text-sm text-atemi-muted">vendeurs actifs</dd>
                  </div>
                )}
                {productCount !== null && (
                  <div>
                    <dt className="font-atemiDisplay text-2xl font-semibold text-atemi-forest">{productCount}</dt>
                    <dd className="text-sm text-atemi-muted">produits publiés</dd>
                  </div>
                )}
              </dl>
            )}
            <Link
              href="/a-propos"
              className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-atemi-pill border border-atemi-forest px-5 py-2.5 text-sm font-semibold text-atemi-forest transition-colors hover:bg-atemi-forest hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2"
            >
              En savoir plus
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={150}>
          <div className="relative isolate flex min-h-[340px] items-end overflow-hidden rounded-[2rem] bg-atemi-forest p-7 text-atemi-ivory shadow-atemi-overlay sm:min-h-[420px] sm:p-10">
            <div aria-hidden="true" className="absolute -right-20 -top-20 size-72 rounded-full border border-atemi-ivory/20" />
            <div aria-hidden="true" className="absolute right-10 top-12 size-36 rounded-full bg-atemi-terracotta/20 blur-2xl" />
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-atemi-charcoal/35 to-transparent" />
            <div className="relative max-w-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-atemi-terracotta">ATEMI · BÉNIN</p>
              <p className="mt-3 font-atemiDisplay text-2xl font-semibold leading-snug sm:text-3xl">
                Des créations à découvrir. Des vendeurs à rencontrer.
              </p>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
