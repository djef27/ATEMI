import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';

export default function CatalogHero() {
  return (
    <section className="relative isolate overflow-hidden bg-atemi-sage-surface">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-40 size-[30rem] rounded-full border border-atemi-forest/15 sm:size-[38rem]" />
      <div aria-hidden="true" className="pointer-events-none absolute right-20 top-12 size-40 rounded-full bg-[radial-gradient(circle,#D97757_0_1px,transparent_1.5px)] bg-[length:14px_14px] opacity-30 sm:right-40 sm:top-16 sm:size-52" />
      <div className="relative mx-auto flex min-h-[300px] max-w-7xl items-center justify-between gap-8 px-4 py-12 sm:min-h-[360px] sm:px-6 sm:py-16">
        <div className="relative z-10 max-w-2xl">
          <p className="mb-4 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">
            <span aria-hidden="true" className="h-px w-8 bg-atemi-terracotta-text" />
            Le catalogue Atémi
          </p>
          <h1 className="font-atemiSerif text-4xl font-semibold leading-[1.02] tracking-tight text-atemi-charcoal sm:text-6xl">
            Des pièces à
            <span className="block text-atemi-forest">découvrir.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-atemi-muted sm:text-base sm:leading-7">
            Mode, beauté et accessoires proposés par les vendeurs de la marketplace.
          </p>
          <Link
            href="#products"
            className="group mt-6 inline-flex min-h-11 items-center gap-2 rounded-atemi-pill bg-atemi-forest px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2"
          >
            Parcourir les produits
            <ArrowDown className="size-4 transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        </div>
        <Link
          href="#products"
          aria-label="Aller aux produits du catalogue"
          className="relative z-10 hidden size-16 shrink-0 items-center justify-center rounded-full border border-atemi-forest/25 bg-white/70 text-atemi-forest transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2 md:flex"
        >
          <ArrowUpRight className="size-6" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
