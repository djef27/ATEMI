'use client';

import { useState } from 'react';
import { Mail, Phone, MapPin, Send, Loader2, CheckCircle } from 'lucide-react';
import { getContactConfig } from '@/lib/site-config';

export default function ContactPage() {
  const contact = getContactConfig();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message }),
      });
      const data = await res.json();
      if (data.success) {
        setSent(true);
      } else {
        setError(data.error || 'Erreur lors de l\'envoi');
      }
    } catch {
      setError('Une erreur inattendue est survenue');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-atemi-ivory">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
        <div className="text-center mb-12">
          <h1 className="mb-4 font-atemiDisplay text-3xl font-bold text-atemi-charcoal sm:text-4xl">Contactez-nous</h1>
          <p className="mx-auto max-w-xl text-atemi-muted">
            Une question ? Écrivez-nous.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Contact info */}
          <div className="space-y-6">
            <div className="flex items-start gap-3 rounded-atemi-md border border-atemi-sand bg-white p-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-atemi-sm bg-atemi-forest/10">
                <Phone className="size-5 text-atemi-forest" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-atemi-charcoal">Téléphone</h3>
                <a href={`tel:${contact.phoneDisplay.replace(/\s/g, '')}`} className="text-sm text-atemi-muted hover:text-atemi-forest">{contact.phoneDisplay}</a>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-atemi-md border border-atemi-sand bg-white p-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-atemi-sm bg-atemi-forest/10">
                <Mail className="size-5 text-atemi-forest" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-atemi-charcoal">Email</h3>
                {contact.email ? (
                    <a href={`mailto:${contact.email}`} className="text-sm text-atemi-muted hover:text-atemi-forest">{contact.email}</a>
                  ) : (
                    <p className="text-sm text-atemi-muted">Non configuré pour le moment</p>
                  )}
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-atemi-md border border-atemi-sand bg-white p-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-atemi-sm bg-atemi-forest/10">
                <MapPin className="size-5 text-atemi-forest" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-atemi-charcoal">Adresse</h3>
                <p className="text-sm text-atemi-muted">{contact.city}, {contact.country}</p>
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="md:col-span-2">
            {sent ? (
              <div role="status" aria-live="polite" className="rounded-atemi-lg border border-atemi-sand bg-white p-8 text-center shadow-atemi-card">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
                <h2 className="mb-2 font-atemiDisplay text-xl font-bold text-atemi-charcoal">Message envoyé</h2>
                <p className="text-atemi-muted">Merci ! On vous répond.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 rounded-atemi-lg border border-atemi-sand bg-white p-6 shadow-atemi-card">
                {error && (
                  <div role="alert" className="rounded-atemi-sm border border-atemi-status-error bg-atemi-status-error-surface p-3 text-sm text-atemi-status-error">{error}</div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="name" className="mb-1 block text-sm font-medium text-atemi-charcoal">Nom *</label>
                    <input id="name" type="text" required value={name} onChange={(e) => setName(e.target.value)}
                      className="min-h-11 w-full rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                      placeholder="Votre nom" />
                  </div>
                  <div>
                    <label htmlFor="email" className="mb-1 block text-sm font-medium text-atemi-charcoal">Email *</label>
                    <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                      className="min-h-11 w-full rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                      placeholder="votre@email.com" />
                  </div>
                </div>

                <div>
                  <label htmlFor="subject" className="mb-1 block text-sm font-medium text-atemi-charcoal">Sujet *</label>
                  <input id="subject" type="text" required value={subject} onChange={(e) => setSubject(e.target.value)}
                    className="min-h-11 w-full rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                    placeholder="Objet de votre message" />
                </div>

                <div>
                  <label htmlFor="message" className="mb-1 block text-sm font-medium text-atemi-charcoal">Message *</label>
                  <textarea id="message" required rows={5} value={message} onChange={(e) => setMessage(e.target.value)}
                    className="w-full resize-none rounded-atemi-md border border-atemi-sand px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest"
                    placeholder="Décrivez votre demande…" />
                </div>

                <button type="submit" disabled={loading}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-atemi-pill bg-atemi-forest px-6 py-3 font-semibold text-white transition-colors hover:bg-atemi-charcoal disabled:opacity-50 sm:w-auto">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Envoyer
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
