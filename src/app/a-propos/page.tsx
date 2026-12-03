import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'À propos',
  description:
    'Marketplace africaine de mode, beauté et accessoires — vendeurs et créateurs, au Bénin d’abord.',
};

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-atemi-ivory">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
        {/* Hero */}
        <div className="text-center mb-16">
          <h1 className="mb-4 font-atemiDisplay text-3xl font-bold text-atemi-charcoal sm:text-4xl">
            À propos d&apos;Atémi
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-atemi-muted">
            La marketplace des talents d&apos;Afrique — marché par marché.
          </p>
        </div>

        {/* Mission */}
        <section className="mb-16">
          <h2 className="mb-4 font-atemiDisplay text-2xl font-bold text-atemi-charcoal">Notre mission</h2>
          <div className="prose prose-gray max-w-none">
            <p className="leading-relaxed text-atemi-muted">
              Atémi aide les créateurs et vendeurs d&apos;Afrique à se faire découvrir, avec une
              plateforme simple et fiable.
            </p>
            <p className="mt-4 leading-relaxed text-atemi-muted">
              Notre nom vient du fon : &ldquo;Atémi&rdquo; signifie &ldquo;beauté&rdquo;.
            </p>
          </div>
        </section>

        {/* Values */}
        <section className="mb-16">
          <h2 className="mb-8 font-atemiDisplay text-2xl font-bold text-atemi-charcoal">Nos valeurs</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              {
                title: 'Qualité',
                description: 'Les informations produit sont fournies pour bien choisir.',
              },
              {
                title: 'Confiance',
                description: 'Paiement et livraison précisés avant validation.',
              },
              {
                title: 'Accessibilité',
                description: 'Moyens de paiement et livraison selon les marchés ouverts.',
              },
              {
                title: 'Communauté',
                description: 'Soutenir les entrepreneurs locaux, marché par marché.',
              },
            ].map((value) => (
              <div key={value.title} className="rounded-atemi-lg border border-atemi-sand bg-white p-6 shadow-atemi-card">
                <h3 className="mb-2 font-atemiDisplay font-semibold text-atemi-charcoal">{value.title}</h3>
                <p className="text-sm text-atemi-muted">{value.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="mb-16">
          <h2 className="mb-8 font-atemiDisplay text-2xl font-bold text-atemi-charcoal">Comment ça marche</h2>
          <div className="space-y-6">
            {[
              { step: '1', title: 'Choisissez vos produits', description: 'Parcourez le catalogue.' },
              { step: '2', title: 'Payez le montant total', description: 'Le prix affiché est payé intégralement en ligne.' },
              { step: '3', title: 'Choisissez une option disponible', description: 'Livraison ou retrait selon le pays et la zone.' },
              { step: '4', title: 'Suivez la livraison', description: 'La commande est préparée puis livrée.' },
            ].map((item) => (
              <div key={item.step} className="flex items-start gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-atemi-forest font-bold text-white">
                  {item.step}
                </div>
                <div>
                  <h3 className="mb-1 font-semibold text-atemi-charcoal">{item.title}</h3>
                  <p className="text-sm text-atemi-muted">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="rounded-atemi-lg bg-atemi-forest p-8 text-center sm:p-12">
          <h2 className="mb-4 font-atemiDisplay text-2xl font-bold text-atemi-ivory">Prêt à découvrir Atémi ?</h2>
          <p className="mb-6 text-atemi-ivory/75">Parcourez le catalogue.</p>
          <Link
            href="/products"
            className="inline-flex min-h-11 items-center rounded-atemi-pill bg-atemi-ivory px-8 py-3 font-semibold text-atemi-forest transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta focus-visible:ring-offset-2 focus-visible:ring-offset-atemi-forest"
          >
            Voir le catalogue
          </Link>
        </section>
      </div>
    </main>
  );
}
