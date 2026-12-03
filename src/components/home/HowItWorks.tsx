'use client';

import { ShoppingBag, CreditCard, Truck } from 'lucide-react';
import SectionHeader from './SectionHeader';
import { useScrollReveal } from '@/hooks/use-scroll-reveal';

const steps = [
  {
    icon: ShoppingBag,
    title: 'Choisissez vos produits',
    description: 'Parcourez le catalogue.',
  },
  {
    icon: CreditCard,
    title: 'Vérifiez les options',
    description: 'Les moyens de paiement disponibles sont présentés avant validation.',
  },
  {
    icon: Truck,
    title: 'Choisissez la réception',
    description: 'Livraison ou retrait selon les options de votre zone.',
  },
];

export default function HowItWorks() {
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="relative overflow-hidden bg-atemi-sand/45 py-16 sm:py-20" ref={ref}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-atemi-forest via-atemi-terracotta to-atemi-forest" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 z-10">
        <div className={`text-center mb-12 transition-[opacity,transform] duration-700 motion-reduce:transition-none ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
          <SectionHeader
            tagline="Simple & rapide"
            title="Comment ça marche"
            align="center"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                className={`rounded-atemi-lg border border-atemi-sand bg-white p-6 text-center transition-[box-shadow,transform] duration-700 motion-reduce:transition-none hover:-translate-y-1 hover:shadow-atemi-card sm:p-8 ${
                  isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
                }`}
                style={{ transitionDelay: `${idx * 150}ms` }}
              >
                <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-atemi-md bg-atemi-forest text-atemi-ivory shadow-atemi-card sm:size-16">
                  <Icon className="w-7 h-7" />
                </div>
                <h3 className="mb-2 font-atemiDisplay text-lg font-semibold text-atemi-charcoal">
                  {idx + 1}. {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-atemi-muted">
                  {step.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
