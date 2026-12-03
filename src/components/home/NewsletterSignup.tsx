'use client';

import { useId, useState } from 'react';
import { Mail, CheckCircle, Loader2 } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';

export default function NewsletterSignup() {
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailId = useId();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setSubmitted(true);
        setValue('');
      } else {
        setError(data.error || 'Erreur');
      }
    } catch {
      setError('Erreur inattendue');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="relative overflow-hidden bg-atemi-forest py-16 sm:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 size-80 rounded-full border border-atemi-ivory/10" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 z-10">
        <ScrollReveal>
          <div className="max-w-xl mx-auto text-center">
            <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-atemi-md bg-atemi-ivory/10 text-atemi-terracotta">
              <Mail className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white mb-3">
              Restez informé(e)
            </h2>
            <p className="text-gray-300 mb-8">
              Recevez les actualités et nouveautés d’Atémi par email.
            </p>

            {submitted ? (
              <div role="status" className="flex items-center justify-center gap-2 text-atemi-ivory">
                <CheckCircle className="w-5 h-5" aria-hidden="true" />
                <span className="font-medium">Merci ! Inscrit(e).</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <label htmlFor={emailId} className="sr-only">Adresse email</label>
                {error && (
                  <p role="alert" className="w-full text-sm text-red-200">{error}</p>
                )}
                <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id={emailId}
                  type="email"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Votre adresse email"
                  required
                  className="min-h-12 flex-1 rounded-atemi-pill border border-atemi-ivory/30 bg-white/10 px-5 py-3.5 text-sm text-white placeholder-atemi-ivory/60 transition-colors focus-visible:border-transparent focus-visible:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-atemi-pill bg-atemi-terracotta px-6 py-3.5 text-sm font-semibold text-atemi-charcoal transition-colors hover:bg-atemi-terracotta-text hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-ivory focus-visible:ring-offset-2 focus-visible:ring-offset-atemi-forest disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "S'inscrire"}
                </button>
                </div>
              </form>
            )}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
