'use client';

import { useState } from 'react';
import { Dialog } from './Dialog';
import { Tabs } from './Tabs';
import { QuantityStepper } from './primitives';

export default function InteractiveShowcase() {
  const [quantity, setQuantity] = useState(1);

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="space-y-3">
        <h2 className="font-atemiDisplay text-lg font-semibold text-atemi-charcoal">Quantité</h2>
        <QuantityStepper value={quantity} max={5} onChange={setQuantity} />
        <p className="text-sm text-atemi-muted">Valeur de démonstration, sans produit ni commande réels.</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-atemiDisplay text-lg font-semibold text-atemi-charcoal">Dialogue et tiroir</h2>
        <div className="flex flex-wrap gap-3">
          <Dialog title="Dialogue" triggerLabel="Ouvrir le dialogue">
            <p>Contenu de démonstration. La touche Échap ferme le dialogue.</p>
          </Dialog>
          <Dialog title="Panneau latéral" triggerLabel="Ouvrir le tiroir" side="right">
            <p>Le même composant natif peut présenter un panneau latéral.</p>
          </Dialog>
        </div>
      </section>
      <section className="lg:col-span-2">
        <h2 className="mb-3 font-atemiDisplay text-lg font-semibold text-atemi-charcoal">Onglets</h2>
        <Tabs
          label="Exemples d’onglets"
          items={[
            { id: 'tab-overview', label: 'Aperçu', content: 'Contenu d’aperçu.' },
            { id: 'tab-details', label: 'Détails', content: 'Contenu détaillé.' },
          ]}
        />
      </section>
    </div>
  );
}
