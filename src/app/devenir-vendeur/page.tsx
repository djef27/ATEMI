'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Store, Loader2, CheckCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import PhoneInput, { PhoneCountry, AFRICAN_COUNTRIES } from '@/components/PhoneInput';

export default function VendorRegistrationPage() {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    phoneCountry: AFRICAN_COUNTRIES[0],
    whatsapp_number: '',
    whatsappCountry: AFRICAN_COUNTRIES[0],
    email: '',
    city: 'Cotonou',
    description: '',
  });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();

      // Create vendor with pending status
      const { error: insertError } = await supabase
        .from('vendors')
        .insert({
          name: form.name.trim(),
          phone: form.phoneCountry ? `+${form.phoneCountry.callingCode} ${form.phone.trim()}` : form.phone.trim() || null,
          whatsapp_number: form.whatsappCountry ? `+${form.whatsappCountry.callingCode} ${form.whatsapp_number.trim()}` : form.whatsapp_number.trim() || null,
          email: form.email.trim() || null,
          city: form.city.trim(),
          country: 'BJ',
          status: 'inactive',
        });

      if (insertError) {
        setError('Erreur lors de l\'inscription. Veuillez réessayer.');
      } else {
        setSent(true);
      }
    } catch {
      setError('Une erreur inattendue est survenue');
    } finally {
      setLoading(false);
    }
  };

  const update = (field: string, value: string | PhoneCountry) => setForm((f) => ({ ...f, [field]: value }));

  return (
    <main className="min-h-screen bg-atemi-ivory">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
        <Link href="/" className="mb-6 inline-flex items-center gap-1 text-sm text-atemi-muted hover:text-atemi-forest">
          <ArrowLeft className="w-4 h-4" />
          Retour à l&apos;accueil
        </Link>

        <div className="text-center mb-8">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-atemi-md bg-atemi-forest/10">
            <Store className="size-7 text-atemi-forest" />
          </div>
          <h1 className="mb-2 font-atemiDisplay text-3xl font-bold text-atemi-charcoal">Devenir vendeur</h1>
          <p className="text-atemi-muted">
            Inscriptions ouvertes au Bénin — autres marchés progressivement.
          </p>
        </div>

        <div className="rounded-atemi-lg border border-atemi-sand bg-white p-6 shadow-atemi-card sm:p-8">
          {sent ? (
            <div className="text-center py-8">
              <CheckCircle className="mx-auto mb-4 size-12 text-atemi-status-success" />
              <h2 className="mb-2 font-atemiDisplay text-xl font-bold text-atemi-charcoal">Demande envoyée</h2>
              <p className="mb-6 text-sm text-atemi-muted">
                Votre demande a bien été enregistrée. L’équipe vous contactera pour la suite.
              </p>
              <Link href="/" className="inline-flex min-h-11 items-center rounded-atemi-pill bg-atemi-forest px-6 py-3 font-semibold text-white hover:bg-atemi-charcoal">
                Retour à l&apos;accueil
              </Link>
            </div>
          ) : (
            <>
              <h2 className="mb-6 font-atemiDisplay text-lg font-semibold text-atemi-charcoal">Informations du vendeur</h2>

              {error && (
                <div role="alert" className="mb-4 rounded-atemi-sm border border-atemi-status-error bg-atemi-status-error-surface p-3 text-sm text-atemi-status-error">{error}</div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="name" className="mb-1 block text-sm font-medium text-atemi-charcoal">Nom de la boutique *</label>
                  <input id="name" type="text" required value={form.name} onChange={(e) => update('name', e.target.value)}
                    className="min-h-11 w-full rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                    placeholder="Ex: Boutique Élégance" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="phone" className="mb-1 block text-sm font-medium text-atemi-charcoal">Téléphone</label>
                    <PhoneInput
                      id="phone"
                      label="Téléphone"
                      value={form.phone}
                      onChange={(val, c) => { update('phone', val); update('phoneCountry', c); }}
                      country={form.phoneCountry?.code}
                      onCountryChange={(c) => update('phoneCountry', c)}
                      placeholder={undefined}
                    />
                  </div>
                  <div>
                    <label htmlFor="whatsapp" className="mb-1 block text-sm font-medium text-atemi-charcoal">WhatsApp</label>
                    <PhoneInput
                      id="whatsapp"
                      label="WhatsApp"
                      value={form.whatsapp_number}
                      onChange={(val, c) => { update('whatsapp_number', val); update('whatsappCountry', c); }}
                      country={form.whatsappCountry?.code}
                      onCountryChange={(c) => update('whatsappCountry', c)}
                      placeholder={undefined}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="email" className="mb-1 block text-sm font-medium text-atemi-charcoal">Email</label>
                    <input id="email" type="email" value={form.email} onChange={(e) => update('email', e.target.value)}
                      className="min-h-11 w-full rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                      placeholder="contact@boutique.com" />
                  </div>
                  <div>
                    <label htmlFor="city" className="mb-1 block text-sm font-medium text-atemi-charcoal">Ville au Bénin *</label>
                    <input id="city" type="text" required value={form.city} onChange={(e) => update('city', e.target.value)}
                      className="min-h-11 w-full rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                      placeholder="Cotonou" />
                  </div>
                </div>

                <div>
                  <label htmlFor="description" className="mb-1 block text-sm font-medium text-atemi-charcoal">Description de votre boutique</label>
                  <textarea id="description" rows={3} value={form.description} onChange={(e) => update('description', e.target.value)}
                    className="w-full resize-none rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                    placeholder="Décrivez vos produits et votre spécialité (optionnel)" />
                </div>

                <button type="submit" disabled={loading}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-atemi-pill bg-atemi-forest py-3 font-semibold text-white transition-colors hover:bg-atemi-charcoal disabled:opacity-50">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Store className="w-4 h-4" />}
                  Soumettre ma demande
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
