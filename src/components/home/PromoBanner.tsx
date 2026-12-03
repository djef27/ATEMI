import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';

export default function PromoBanner() {
  return (
    <section className="bg-atemi-ivory py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal>
          <div className="relative isolate overflow-hidden rounded-[2rem] bg-atemi-charcoal px-6 py-10 text-atemi-ivory sm:px-10 sm:py-14 lg:px-16">
            <div aria-hidden="true" className="absolute -right-16 -top-24 size-80 rounded-full border border-atemi-terracotta/40" />
            <div aria-hidden="true" className="absolute right-16 top-0 h-full w-px rotate-12 bg-atemi-ivory/10" />
            <div className="relative max-w-2xl">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-atemi-terracotta">Au fil des découvertes</p>
              <h2 className="font-atemiDisplay text-3xl font-semibold leading-tight sm:text-4xl">
                Votre prochain coup de cœur est peut-être ici.
              </h2>
              <p className="mt-4 max-w-xl leading-7 text-atemi-ivory/75">
                Parcourez les créations proposées par les vendeurs et consultez les informations de chaque produit.
              </p>
              <Link
                href="/products"
                className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-atemi-pill bg-atemi-terracotta px-6 py-3 text-sm font-semibold text-atemi-charcoal transition-colors hover:bg-atemi-terracotta-text hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-ivory focus-visible:ring-offset-2 focus-visible:ring-offset-atemi-charcoal"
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
