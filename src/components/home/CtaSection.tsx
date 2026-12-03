import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export default function CtaSection() {
  return (
    <section className="bg-atemi-ivory px-4 pb-16 sm:px-6 sm:pb-20">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-atemi-xl border border-atemi-sand bg-white p-6 sm:flex-row sm:items-center sm:p-9">
        <div>
          <h2 className="font-atemiDisplay text-xl font-semibold text-atemi-charcoal sm:text-2xl">
            Une idée en tête ?
          </h2>
          <p className="mt-2 text-sm leading-6 text-atemi-muted">
            Retrouvez les produits proposés dans le catalogue.
          </p>
        </div>
        <Link
          href="/products"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-atemi-pill bg-atemi-forest px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2"
        >
          Voir le catalogue
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
