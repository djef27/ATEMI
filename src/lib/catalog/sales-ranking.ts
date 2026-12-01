/**
 * UX-35 — classement « meilleures ventes » côté base.
 *
 * Le tri `best` du catalogue chargeait tous les produits actifs puis toutes
 * les lignes `order_items` correspondantes pour compter et trier en mémoire.
 * Ce module préfère l'agrégat SQL `product_sales_counts(uuid[])`
 * (migration `20261201100000_ux35_product_sales_counts.sql`, NON APPLIQUÉE),
 * et retombe sur le comptage ligne à ligne si la fonction n'existe pas encore
 * en base : le catalogue continue de fonctionner avant application.
 *
 * L'exécution réelle de la RPC reste NON VÉRIFIÉE (aucune migration appliquée,
 * aucune requête distante émise pendant l'audit).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type SalesCounts = Map<string, number>;

interface SalesCountRow {
  product_id: string;
  sales_count: number | string;
}

interface OrderItemRow {
  product_id: string;
  quantity?: number | string | null;
}

const SALES_COUNTS_RPC = 'product_sales_counts';

/**
 * Nombre d'unités vendues par produit, pour la liste de produits donnée.
 * Jamais d'exception : en cas d'échec complet, la carte reste vide et le
 * catalogue est trié par date de création.
 */
export async function fetchSalesCounts(
  supabase: SupabaseClient,
  productIds: string[]
): Promise<SalesCounts> {
  const counts: SalesCounts = new Map();

  if (productIds.length === 0) {
    return counts;
  }

  // 1. Agrégat dans la base (migration préparée).
  try {
    const { data, error } = await supabase.rpc(SALES_COUNTS_RPC, {
      p_product_ids: productIds,
    });

    if (!error && Array.isArray(data)) {
      for (const row of data as SalesCountRow[]) {
        if (row && row.product_id) {
          counts.set(row.product_id, Number(row.sales_count) || 0);
        }
      }
      return counts;
    }
  } catch {
    // Fonction absente ou erreur réseau : on tente le repli ci-dessous.
  }

  // 2. Repli : comptage ligne à ligne sur order_items (comportement
  //    d'avant-correction), borné aux produits du catalogue affiché.
  try {
    const { data: items, error: itemsError } = await supabase
      .from('order_items')
      .select('product_id, quantity')
      .in('product_id', productIds);

    if (!itemsError && Array.isArray(items)) {
      for (const item of items as OrderItemRow[]) {
        if (item && item.product_id) {
          const quantity = Number(item.quantity);
          counts.set(
            item.product_id,
            (counts.get(item.product_id) || 0) + (Number.isFinite(quantity) && quantity > 0 ? quantity : 1)
          );
        }
      }
    }
  } catch {
    // Classement indisponible : le catalogue reste affiché sans rang.
  }

  return counts;
}
