'use client';

import { useCallback, useEffect, useState } from 'react';

interface VariantRow {
  id: string;
  name: string;
  shade_label: string | null;
  shade_hex: string | null;
  selling_price: number;
  stock: number;
  is_active: boolean;
}

interface VariantManagerProps {
  productId: string | null;
  /** '/api/vendor/produits' or '/api/admin/produits' */
  endpointBase: string;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-gray-300 text-gray-900 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:border-transparent';

/**
 * Phase 3 §3.3: variants back-office UI on top of the existing
 * GET/POST /api/{vendor,admin}/produits/[id]/variantes routes
 * (auth + product ownership + rate limit server-side).
 * Renders nothing until a product is selected for editing.
 */
export default function VariantManager({ productId, endpointBase }: VariantManagerProps) {
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stock, setStock] = useState('0');
  const [shadeLabel, setShadeLabel] = useState('');
  const [shadeHex, setShadeHex] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${endpointBase}/${productId}/variantes`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || 'Variantes indisponibles (migration appliquée ?)');
        setVariants([]);
      } else {
        setVariants(json.data || []);
      }
    } catch {
      setError('Variantes indisponibles (réseau)');
    } finally {
      setLoading(false);
    }
  }, [endpointBase, productId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!productId) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${endpointBase}/${productId}/variantes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          selling_price: Number(sellingPrice),
          stock: Number(stock || 0),
          shade_label: shadeLabel.trim() || null,
          shade_hex: /^#[0-9a-fA-F]{6}$/.test(shadeHex.trim()) ? shadeHex.trim() : null,
          is_active: true,
          sort_order: variants.length,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || 'Création impossible');
        return;
      }
      setName('');
      setSellingPrice('');
      setStock('0');
      setShadeLabel('');
      setShadeHex('');
      await load();
    } catch {
      setError('Création impossible (réseau)');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pt-2" data-testid="variant-manager">
      <span className="block text-sm font-medium text-gray-700 mb-2">Variantes (teinte, longueur, contenance…)</span>
      {loading ? (
        <p className="text-sm text-gray-500">Chargement des variantes…</p>
      ) : variants.length === 0 ? (
        <p className="text-sm text-gray-500">Aucune variante — le produit se vend au prix principal ci-dessus.</p>
      ) : (
        <ul className="space-y-1.5 mb-3">
          {variants.map((v) => (
            <li key={v.id} className="flex items-center gap-2 text-sm text-gray-700">
              {v.shade_hex ? (
                <span aria-hidden="true" className="inline-block size-4 rounded-full border border-gray-300" style={{ backgroundColor: v.shade_hex }} />
              ) : null}
              <span className="font-medium">{v.name}</span>
              {v.shade_label ? <span className="text-gray-500">({v.shade_label})</span> : null}
              <span className="text-gray-500">— {v.selling_price} FCFA · stock {v.stock}{v.is_active ? '' : ' · inactive'}</span>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="text-sm text-red-600 mb-2">{error}</p>
      ) : null}
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        <div className="sm:col-span-2">
          <label htmlFor="vm-name" className="block text-sm font-medium text-gray-700 mb-1">Nom de la variante *</label>
          <input id="vm-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Ex. Teinte 03 — Miel" />
        </div>
        <div>
          <label htmlFor="vm-price" className="block text-sm font-medium text-gray-700 mb-1">Prix (FCFA) *</label>
          <input id="vm-price" required type="number" min="0" step="1" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="vm-stock" className="block text-sm font-medium text-gray-700 mb-1">Stock</label>
          <input id="vm-stock" type="number" min="0" step="1" value={stock} onChange={(e) => setStock(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="vm-shade" className="block text-sm font-medium text-gray-700 mb-1">Teinte (libellé + hex #RRGGBB)</label>
          <div className="flex gap-2">
            <input id="vm-shade" value={shadeLabel} onChange={(e) => setShadeLabel(e.target.value)} className={inputCls} placeholder="Miel" />
            <input aria-label="Teinte hexadécimale" value={shadeHex} onChange={(e) => setShadeHex(e.target.value)} className={inputCls} placeholder="#B07D4F" />
          </div>
        </div>
        <div className="sm:col-span-5">
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-primary-500 text-white text-sm font-medium disabled:opacity-50">
            {saving ? 'Ajout…' : 'Ajouter la variante'}
          </button>
        </div>
      </form>
    </div>
  );
}
