import { Truck, CreditCard, Shield, MessageCircle } from 'lucide-react';
import SectionHeader from './SectionHeader';
import { ScrollReveal } from './ScrollReveal';

const engagements = [
  {
    icon: Truck,
    title: 'Options de réception',
    description: 'Les options disponibles sont indiquées selon votre zone.',
  },
  {
    icon: CreditCard,
    title: 'Paiement affiché',
    description: 'Les moyens disponibles sont présentés avant validation.',
  },
  {
    icon: Shield,
    title: 'Informations produit',
    description: 'Consultez les détails fournis sur chaque fiche avant votre choix.',
  },
  {
    icon: MessageCircle,
    title: 'Besoin d’aide ?',
    description: 'Retrouvez les coordonnées de l’équipe sur la page contact.',
  },
];

export default function TrustEngagements() {
  return (
    <section className="relative overflow-hidden bg-atemi-ivory py-16 sm:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 size-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-atemi-sand/40 blur-[120px]" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 z-10">
        <ScrollReveal>
          <SectionHeader
            tagline="Informations utiles"
            title="À savoir avant de choisir"
            align="center"
          />
        </ScrollReveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {engagements.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={idx} delay={idx * 100}>
                <div className="group rounded-atemi-lg border border-atemi-sand bg-white p-6 text-center transition-[box-shadow,transform] duration-atemi-base motion-reduce:transition-none hover:-translate-y-1 hover:shadow-atemi-card">
                  <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-atemi-md bg-atemi-forest/10 text-atemi-forest transition-colors group-hover:bg-atemi-forest group-hover:text-white">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="mb-2 font-atemiDisplay font-semibold text-atemi-charcoal">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-atemi-muted">
                    {item.description}
                  </p>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
