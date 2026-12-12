import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'À propos',
  description:
    'Découvrez Atémi, une boutique de beauté, soins et accessoires proposés par des vendeurs indépendants.',
};

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-atemi-ivory">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:py-20">
        <section className="grid items-end gap-10 border-b border-atemi-sand pb-12 sm:pb-16 lg:grid-cols-[1.2fr_.8fr] lg:gap-16">
          <div>
            <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-atemi-terracotta-text">
              Notre histoire
            </p>
            <h1 className="max-w-3xl font-atemiSerif text-5xl font-medium leading-[0.98] tracking-tight text-atemi-charcoal sm:text-6xl lg:text-7xl">
              Le beau mérite
              <span className="block italic text-atemi-terracotta-text">d’être découvert.</span>
            </h1>
          </div>
          <div className="max-w-lg pb-1">
            <p className="text-lg leading-8 text-atemi-muted">
              Atémi est une boutique qui aide les créateurs et vendeurs indépendants à faire
              découvrir leurs produits, simplement.
            </p>
            <p className="mt-4 text-sm leading-7 text-atemi-muted">
              Chaque nouvelle étape se construit avec les vendeurs et les clientes et clients,
              en privilégiant des informations produit claires et des options présentées avant l’achat.
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex min-h-11 items-center rounded-atemi-pill bg-atemi-charcoal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2"
            >
              Explorer la boutique
            </Link>
          </div>
        </section>

        <section className="grid gap-12 py-12 sm:py-16 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
          <div>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">
              Notre mission
            </p>
            <h2 className="font-atemiSerif text-3xl font-medium leading-tight text-atemi-charcoal sm:text-4xl">
              Une rencontre entre les produits et celles et ceux qui les cherchent.
            </h2>
          </div>
          <div className="grid gap-0 sm:grid-cols-2 sm:gap-x-10">
            {[
              {
                number: '01',
                title: 'Des choix éclairés',
                description: 'Les fiches présentent les informations disponibles pour choisir en connaissance de cause.',
              },
              {
                number: '02',
                title: 'La confiance',
                description: 'Les modalités de paiement et de réception sont précisées avant la validation.',
              },
              {
                number: '03',
                title: 'Un accès simple',
                description: 'Parcourir la boutique et passer commande ne nécessite pas de créer un compte.',
              },
              {
                number: '04',
                title: 'Selon votre zone',
                description: 'Les paiements et options de livraison dépendent du pays et de la zone sélectionnés.',
              },
            ].map((value) => (
              <article key={value.number} className="border-t border-atemi-sand py-5 sm:py-6">
                <p className="mb-5 text-xs font-medium tracking-[0.16em] text-atemi-terracotta-text">{value.number}</p>
                <h3 className="font-atemiSerif text-xl font-medium text-atemi-charcoal">{value.title}</h3>
                <p className="mt-2 text-sm leading-6 text-atemi-muted">{value.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="grid gap-8 border-t border-atemi-sand py-12 sm:py-16 lg:grid-cols-[.8fr_1.2fr] lg:items-start lg:gap-20">
          <div>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">
              Acheter sur Atémi
            </p>
            <h2 className="font-atemiSerif text-3xl font-medium text-atemi-charcoal sm:text-4xl">
              De la découverte à la réception.
            </h2>
          </div>
          <ol className="divide-y divide-atemi-sand border-y border-atemi-sand">
            {[
              { title: 'Parcourez le catalogue', description: 'Découvrez les produits proposés par les vendeurs.' },
              { title: 'Vérifiez les options', description: 'Consultez le prix, les moyens de paiement et les options de réception disponibles.' },
              { title: 'Suivez votre commande', description: 'Retrouvez les informations de suivi communiquées pour votre commande.' },
            ].map((item, index) => (
              <li key={item.title} className="grid gap-2 py-5 sm:grid-cols-[3rem_1fr] sm:gap-4">
                <span className="font-atemiSerif text-xl text-atemi-terracotta-text">0{index + 1}</span>
                <div>
                  <h3 className="font-semibold text-atemi-charcoal">{item.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-atemi-muted">{item.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col items-start justify-between gap-6 bg-atemi-sand/45 p-6 sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="font-atemiSerif text-2xl font-medium text-atemi-charcoal sm:text-3xl">À vous de découvrir.</h2>
            <p className="mt-2 text-sm leading-6 text-atemi-muted">Parcourez les produits et les créations de la boutique.</p>
          </div>
          <Link
            href="/products"
            className="inline-flex min-h-11 shrink-0 items-center rounded-atemi-pill bg-atemi-charcoal px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2"
          >
            Voir la boutique
          </Link>
        </section>
      </div>
    </main>
  );
}
