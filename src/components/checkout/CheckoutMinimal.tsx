"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/stores/cart";
import PhoneInput, { PhoneCountry, AFRICAN_COUNTRIES } from "@/components/PhoneInput";
import { formatPrice } from "@/lib/utils";

// Types pour le formulaire de checkout minimaliste
interface CheckoutFormData {
  fullName: string;
  phone: string;
  address: string;
  email: string;
}

interface QuoteStockIssue {
  product_id: string;
  name: string;
  requested: number;
  available: number;
  reason?: string;
}

interface QuoteResponse {
  success: boolean;
  data?: {
    items: Array<{ product_id: string; name: string; unit_price: number; quantity: number; line_total: number }>;
    subtotal: number;
    delivery: { required: boolean; zone_id: string | null; zone_name: string | null; city: string | null; country: string | null; fee: number };
    delivery_fee: number;
    total: number;
    currency: string;
    payment_model: string;
    stock_changed: boolean;
    stock_issues: QuoteStockIssue[];
    warnings: string[];
  };
  error?: string;
}

interface OrderResponse {
  success: boolean;
  data?: {
    order_id: string;
    order_number: string;
    tracking_token: string;
  };
  error?: string;
}

function generateIdempotencyToken(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function CheckoutMinimal({ onSuccess }: { onSuccess?: () => void }) {
  const router = useRouter();
  const items = useCart((s) => s.items);

  // Sous-total local du panier (snapshot client). Utilisé uniquement pour
  // signaler l'écart avec le devis serveur — jamais pour le total affiché.
  const cartSubtotal = useMemo(
    () => items.reduce((sum, item) => sum + (item.selling_price || 0) * item.quantity, 0),
    [items]
  );

  // État du formulaire : 4 champs (nom, téléphone, adresse, email optionnel)
  const [form, setForm] = useState<CheckoutFormData>({ fullName: "", phone: "", address: "", email: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutFormData, string>>>({});

  // Payload-stable idempotency token (minted once per distinct order payload,
  // reused on retry / double-tap so the server can dedupe).
  const orderSignature = useMemo(
    () =>
      JSON.stringify({
        items: items.map((i) => [i.product_id, i.quantity]),
        fullName: form.fullName,
        phone: form.phone,
        email: form.email,
        address: form.address,
      }),
    [items, form.fullName, form.phone, form.email, form.address]
  );
  const idempotencyTokenRef = useRef<string>(generateIdempotencyToken());
  useEffect(() => {
    idempotencyTokenRef.current = generateIdempotencyToken();
  }, [orderSignature]);

  // Quote du panier (total côté serveur)
  const [quote, setQuote] = useState<QuoteResponse["data"] | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(true);

  // Pays sélectionné pour le téléphone (défaut BJ)
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>(AFRICAN_COUNTRIES[0]);

  // États de soumission
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Récupérer le quote via /api/cart/quote quand les items sont prêts
  useEffect(() => {
    let cancelled = false;
    if (items.length === 0) {
      setLoadingQuote(false);
      return;
    }
    setLoadingQuote(true);
    setQuoteError(null);

    const fetchQuote = async () => {
      try {
        const response = await fetch("/api/cart/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: items.map((item) => ({ product_id: item.product_id, quantity: item.quantity })),
            // Le checkout minimaliste n'envoie aucune ville/zone : le devis
            // serveur est calculé sans frais de livraison ici ; la commande
            // RPC dérive les montants finaux.
            delivery_required: false,
          }),
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
          if (!cancelled) setQuoteError(data.error || "Impossible de calculer le devis");
          setLoadingQuote(false);
          return;
        }
        if (!cancelled) setQuote(data.data);
        setLoadingQuote(false);
      } catch (error) {
        if (!cancelled) {
          setQuoteError("Erreur réseau lors du calcul du devis");
          setLoadingQuote(false);
        }
      }
    };

    fetchQuote();
    return () => { cancelled = true; };
  }, [items]);

  // Validation du formulaire minimaliste
  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof CheckoutFormData, string>> = {};
    if (!form.fullName?.trim()) newErrors.fullName = "Veuillez saisir votre nom complet.";
    if (!form.phone?.trim()) newErrors.phone = "Veuillez saisir un numéro de téléphone valide.";
    if (!form.address?.trim()) newErrors.address = "Veuillez saisir votre adresse de livraison.";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Gestion du téléphone via PhoneInput
  const handlePhoneChange = (phone: string, country: PhoneCountry) => {
    setForm({ ...form, phone });
    setPhoneCountry(country);
  };

  // Soumission : appeler /api/orders
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    // BIZ-003 : si le stock a changé depuis le panier (le devis serveur l'a
    // signalé), on ne crée pas de commande.
    if (quote && (quote.stock_changed || (quote.stock_issues?.length ?? 0) > 0)) {
      setOrderError("Les stocks ont changé depuis l'ajout au panier. Modifiez votre panier avant de poursuivre.");
      return;
    }
    setSubmitting(true);
    setOrderError(null);

    try {
      // Payload-stable idempotency token (minted once per distinct order payload,
      // reused on retry / double-tap so the server can dedupe see ref above).
      const idempotencyToken = idempotencyTokenRef.current;

      // Préparer les données pour /api/orders
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `order-${idempotencyToken}`,
        },
        body: JSON.stringify({
          customer_name: form.fullName.trim(),
          customer_phone: form.phone,
          customer_email: form.email?.trim() || null,
          delivery_address: form.address.trim() || null,
          items: quote?.items.map((item) => ({ product_id: item.product_id, quantity: item.quantity })) || [],
        }),
      });

      const data: OrderResponse = await response.json();
      if (!response.ok || !data.success) {
        setOrderError(data.error || "Erreur lors de la création de la commande");
        setSubmitting(false);
        return;
      }

      // Succès
      if (onSuccess) onSuccess();
      router.push("/confirmation");
    } catch (error) {
      setOrderError("Erreur réseau lors de la création de la commande");
      setSubmitting(false);
    }
  };

  // Affichage des erreurs du quote
  if (quoteError) {
    return (
      <div className="p-6">
        <p className="text-rose-600">{quoteError}</p>
      </div>
    );
  }

  // Récapitulatif du panier + formulaire
  return (
    <section className="p-6 bg-atemi-ivory">
      <h2 className="font-atemiSerif text-2xl text-atemi-charcoal mb-4">Commande</h2>

      {/* Récapitulatif du panier (total côté serveur) */}
      {quote && (
        <div className="mb-6">
          {quote.items.map((item, index) => (
            <div key={index} className="flex justify-between mb-2">
              <span className="text-atemi-charcoal">{item.name} × {item.quantity}</span>
              <span className="text-atemi-charcoal">{formatPrice(item.line_total)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t pt-2">
            <span className="text-atemi-muted">Total</span>
            <span className="font-bold text-atemi-terracotta">{formatPrice(quote.total)}</span>
          </div>
        </div>
      )}

      {/* BIZ-002 : signaler l'écart entre le panier local et le devis serveur.
          Le devis serveur reste la seule source de vérité pour l'affichage. */}
      {quote && quote.subtotal !== cartSubtotal && (
        <p
          role="status"
          className="mb-4 rounded-atemi-md border border-atemi-sand bg-atemi-sand/45 p-3 text-sm text-atemi-charcoal"
        >
          Écart de prix : le panier local indiquait {formatPrice(cartSubtotal)}, mais le devis serveur (autoritatif) totalise {formatPrice(quote.subtotal)}.
        </p>
      )}

      {/* BIZ-003 : avertir quand le stock a changé depuis le panier. */}
      {quote && (quote.stock_changed || (quote.stock_issues?.length ?? 0) > 0) && (
        <div
          role="alert"
          className="mb-4 rounded-atemi-md border border-rose-300 bg-rose-50 p-3 text-sm text-rose-700"
        >
          <p className="font-semibold">Les stocks ont changé depuis l&apos;ajout au panier.</p>
          {(quote.stock_issues || []).map((issue) => (
            <p key={issue.product_id} className="mt-1">
              {issue.name} — demandé(s): {issue.requested}, disponible: {issue.available}
            </p>
          ))}
          {(quote.warnings || []).map((warning) => (
            <p key={warning} className="mt-1">{warning}</p>
          ))}
        </div>
      )}

      {/* Formulaire minimaliste : nom, téléphone, adresse, email optionnel */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="fullName" className="block text-sm font-medium text-atemi-charcoal mb-1">
            Nom complet *
          </label>
          <input
            id="fullName"
            type="text"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            required
            className="w-full rounded-atemi-md border border-atemi-sand bg-white px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
          />
          {errors.fullName && <p className="mt-1 text-xs text-rose-600">{errors.fullName}</p>}
        </div>

        <div>
          <PhoneInput
            id="phone"
            value={form.phone}
            onChange={handlePhoneChange}
            country={phoneCountry?.code}
            onCountryChange={setPhoneCountry}
            required
            label="Numéro de téléphone"
          />
          {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone}</p>}
        </div>

        <div>
          <label htmlFor="address" className="block text-sm font-medium text-atemi-charcoal mb-1">
            Adresse de livraison *
          </label>
          <input
            id="address"
            type="text"
            placeholder="Quartier, repère, précisions"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            required
            className="w-full rounded-atemi-md border border-atemi-sand bg-white px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
          />
          {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address}</p>}
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-atemi-charcoal mb-1">
            Email (facultatif)
          </label>
          <input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-atemi-md border border-atemi-sand bg-white px-4 py-3 text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
          />
          {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
        </div>

        <button
          type="submit"
          disabled={submitting || Boolean(quote?.stock_changed) || (quote?.stock_issues?.length ?? 0) > 0}
          className="w-full rounded-atemi-pill bg-atemi-terracotta text-atemi-ivory font-medium py-3 transition-colors hover:bg-atemi-terracotta-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40 disabled:opacity-50"
        >
          {submitting ? "Création en cours..." : "Passer commande"}
        </button>

        {orderError && (
          <p className="text-rose-600" role="alert">{orderError}</p>
        )}
      </form>
    </section>
  );
}

export default CheckoutMinimal;
