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
    <section className="relative overflow-hidden border-y border-atemi-sand bg-white py-16 sm:py-20">

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 z-10">
        <ScrollReveal>
          <div className="max-w-xl mx-auto text-center">
            <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-full bg-atemi-sand/60 text-atemi-terracotta-text">
              <Mail className="w-6 h-6" />
            </div>
            <h2 className="mb-3 font-atemiSerif text-3xl font-medium text-atemi-charcoal sm:text-4xl">
              Restez informé(e)
            </h2>
            <p className="mb-8 text-atemi-muted">
              Recevez les actualités et nouveautés d’Atémi par email.
            </p>

            {submitted ? (
              <div role="status" className="flex items-center justify-center gap-2 text-atemi-sage-text">
                <CheckCircle className="w-5 h-5" aria-hidden="true" />
                <span className="font-medium">Merci ! Inscrit(e).</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <label htmlFor={emailId} className="sr-only">Adresse email</label>
                {error && (
                  <p role="alert" className="w-full text-sm text-atemi-status-error">{error}</p>
                )}
                <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id={emailId}
                  type="email"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Votre adresse email"
                  required
                  className="min-h-12 flex-1 rounded-atemi-pill border border-atemi-sand bg-atemi-ivory px-5 py-3.5 text-sm text-atemi-charcoal placeholder-atemi-muted transition-colors focus-visible:border-transparent focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-charcoal focus-visible:ring-offset-2 disabled:opacity-50"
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
