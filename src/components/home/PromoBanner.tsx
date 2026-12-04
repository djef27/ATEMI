import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';

export default function PromoBanner() {
  return (
    <section className="bg-atemi-ivory py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal>
          <div className="relative isolate overflow-hidden border-y border-atemi-sand bg-atemi-sand/40 px-6 py-10 sm:px-10 sm:py-14 lg:px-16">
            <div aria-hidden="true" className="absolute -right-16 -top-24 size-80 rounded-full border border-atemi-terracotta/30" />
            <div className="relative max-w-2xl">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">Au fil des découvertes</p>
              <h2 className="font-atemiSerif text-3xl font-medium leading-tight text-atemi-charcoal sm:text-4xl">
                Votre prochain coup de cœur est peut-être ici.
              </h2>
              <p className="mt-4 max-w-xl leading-7 text-atemi-muted">
                Parcourez les créations proposées par les vendeurs et consultez les informations de chaque produit.
              </p>
              <Link
                href="/products"
                className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2"
              >
                Parcourir le catalogue
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
