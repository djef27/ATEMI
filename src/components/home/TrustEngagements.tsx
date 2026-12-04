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
                <div className="group border-t border-atemi-sand px-4 py-6 text-center transition-colors duration-atemi-base motion-reduce:transition-none hover:bg-atemi-sand/20 sm:px-5">
                  <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-full bg-atemi-sand/60 text-atemi-charcoal transition-colors group-hover:bg-atemi-terracotta/20">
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
