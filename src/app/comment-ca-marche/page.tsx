import Link from 'next/link';
import { ShoppingBag, CreditCard, Truck, CheckCircle } from 'lucide-react';

const steps = [
  {
    icon: ShoppingBag,
    title: 'Choisissez vos produits',
    description: 'Ajoutez vos choix au panier.',
  },
  {
    icon: CreditCard,
    title: 'Vérifiez les options de paiement',
    description: 'Tout est affiché avant validation.',
  },
  {
    icon: Truck,
    title: 'Choisissez une option de réception',
    description: 'Livraison ou retrait, selon votre zone.',
  },
  {
    icon: CheckCircle,
    title: 'Suivez votre commande',
    description: 'Dans votre espace client.',
  },
];

export default function CommentCaMarchePage() {
  return (
    <main className="min-h-screen bg-atemi-ivory">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
        <div className="text-center mb-12">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-atemi-terracotta-text">Simple &amp; transparent</p>
          <h1 className="mb-4 font-atemiDisplay text-3xl font-semibold tracking-tight text-atemi-charcoal sm:text-4xl">
            Comment ça marche&nbsp;?
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-atemi-muted">
            De la sélection à la réception, en quatre étapes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-12">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                className="flex gap-4 rounded-atemi-lg border border-atemi-sand bg-white p-6 shadow-atemi-card"
              >
                <div className="flex size-12 shrink-0 items-center justify-center rounded-atemi-md bg-atemi-forest/10 text-atemi-forest">
                  <Icon className="size-5" />
                </div>
                <div>
                  <h3 className="mb-1 font-atemiDisplay font-semibold text-atemi-charcoal">
                    {idx + 1}. {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-atemi-muted">
                    {step.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-atemi-lg bg-atemi-forest p-6 text-center sm:p-8">
          <h2 className="mb-2 font-atemiDisplay text-xl font-semibold text-atemi-ivory">Prêt à commander&nbsp;?</h2>
          <p className="mb-6 text-atemi-ivory/75">
            Parcourez le catalogue.
          </p>
          <Link
            href="/products"
            className="inline-flex min-h-11 items-center rounded-atemi-pill bg-atemi-ivory px-6 py-3 font-semibold text-atemi-forest transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta focus-visible:ring-offset-2 focus-visible:ring-offset-atemi-forest"
          >
            Voir le catalogue
          </Link>
        </div>
      </div>
    </main>
  );
}
