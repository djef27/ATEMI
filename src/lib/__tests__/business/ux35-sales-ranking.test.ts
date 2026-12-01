import fs from 'fs';
import path from 'path';

/**
 * UX-35 — classement « meilleures ventes » côté base.
 *
 * Le constat : le tri `best` de `src/app/products/page.tsx` chargeait tous les
 * produits actifs puis toutes les lignes `order_items` correspondantes pour
 * compter et trier en mémoire (pagination en mémoire, réponse potentiellement
 * très lourde, et lecture soumise aux droits RLS du visiteur).
 *
 * Correction préparée :
 *  1. une RPC agrégée `product_sales_counts(uuid[])` (migration NON APPLIQUÉE,
 *     agrégat `SUM(quantity)` dans la base, plafonnée) ;
 *  2. un helper qui appelle la RPC et retombe sur le comptage `order_items`
 *     si la migration n'est pas encore appliquée.
 *
 * L'exécution de la RPC en base reste NON VÉRIFIÉE : aucune migration n'a été
 * appliquée et aucune requête distante n'a été émise.
 */
const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('UX-35 — helper de classement des ventes', () => {
  it('utilise la RPC agrégée avec repli sur le comptage order_items', async () => {
    const { fetchSalesCounts } = await import('@/lib/catalog/sales-ranking');

    // 1. RPC disponible (migration appliquée) : on utilise l'agrégat de base.
    const rpcRows = [
      { product_id: 'p1', sales_count: 12 },
      { product_id: 'p2', sales_count: 3 },
    ];
    const rpcOk = {
      rpc: jest.fn().mockResolvedValue({ data: rpcRows, error: null }),
      from: jest.fn(),
    };
    const countsOk = await fetchSalesCounts(
      rpcOk as never,
      ['p1', 'p2']
    );
    expect(rpcOk.rpc).toHaveBeenCalledWith('product_sales_counts', {
      p_product_ids: ['p1', 'p2'],
    });
    expect(rpcOk.from).not.toHaveBeenCalled();
    expect(countsOk.get('p1')).toBe(12);
    expect(countsOk.get('p2')).toBe(3);

    // 2. RPC absente (migration non appliquée) : repli sur order_items.
    const fallbackItems = [
      { product_id: 'p1', quantity: 2 },
      { product_id: 'p1', quantity: 3 },
      { product_id: 'p2', quantity: 1 },
    ];
    const fallbackIn = jest
      .fn()
      .mockResolvedValue({ data: fallbackItems, error: null });
    const chain = {
      select: jest.fn().mockReturnValue({ in: fallbackIn }),
    };
    const rpcKo = {
      rpc: jest.fn().mockResolvedValue({ data: null, error: { message: 'function not found' } }),
      from: jest.fn().mockReturnValue(chain),
    };
    const countsFallback = await fetchSalesCounts(rpcKo as never, ['p1', 'p2']);
    expect(rpcKo.from).toHaveBeenCalledWith('order_items');
    expect(chain.select).toHaveBeenCalledWith('product_id, quantity');
    expect(fallbackIn).toHaveBeenCalledWith('product_id', ['p1', 'p2']);
    expect(countsFallback.get('p1')).toBe(5);
    expect(countsFallback.get('p2')).toBe(1);

    // 3. Aucun identifiant : ni RPC ni requête.
    const idle = { rpc: jest.fn(), from: jest.fn() };
    const countsIdle = await fetchSalesCounts(idle as never, []);
    expect(idle.rpc).not.toHaveBeenCalled();
    expect(idle.from).not.toHaveBeenCalled();
    expect(countsIdle.size).toBe(0);

    // 4. Tout échoue : carte vide, jamais d'exception propagée.
    const failingIn = jest
      .fn()
      .mockResolvedValue({ data: null, error: { message: 'boom' } });
    const failing = {
      rpc: jest.fn().mockResolvedValue({ data: null, error: { message: 'boom' } }),
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({ in: failingIn }),
      }),
    };
    const countsFailing = await fetchSalesCounts(failing as never, ['p1']);
    expect(countsFailing.size).toBe(0);
  });

  it('la page catalogue appelle le helper pour le tri « meilleures ventes »', () => {
    const page = read('src/app/products/page.tsx');
    expect(page).toMatch(/from ['"]@\/lib\/catalog\/sales-ranking['"]/);
    expect(page).toMatch(/fetchSalesCounts\(/);
    // Le comptage manuel en mémoire ne doit plus être écrit dans la page.
    expect(page).not.toMatch(/from\('order_items'\)/);
  });
});

describe('UX-35 — migration préparée de la RPC agrégée (NON APPLIQUÉE)', () => {
  const MIGRATION_PATH =
    'supabase/migrations/20261201100000_ux35_product_sales_counts.sql';

  it('le fichier SQL préparé existe et porte l’avertissement de non-application', () => {
    expect(fs.existsSync(path.join(process.cwd(), MIGRATION_PATH))).toBe(true);
    expect(read(MIGRATION_PATH).trimStart()).toMatch(
      /^--\s*MIGRATION NON APPLIQUÉE — application nécessitant autorisation explicite du propriétaire/
    );
  });

  it('définit product_sales_counts avec un agrégat SUM et un plafond', () => {
    const sql = read(MIGRATION_PATH);
    expect(sql).toMatch(
      /create or replace function public\.product_sales_counts\(p_product_ids uuid\[\]\)/i
    );
    expect(sql).toMatch(/sum\(oi\.quantity\)/i);
    expect(sql).toMatch(/group by oi\.product_id/i);
    expect(sql).toMatch(/security definer/i);
    expect(sql).toMatch(/set search_path = ''/i);
    expect(sql).toMatch(/array_length\(p_product_ids,\s*1\)/i);
    expect(sql).toMatch(/raise exception/i);
  });

  it('révoque PUBLIC et n’accorde l’exécution qu’aux rôles applicatifs', () => {
    const sql = read(MIGRATION_PATH);
    expect(sql).toMatch(
      /revoke all on function public\.product_sales_counts\(uuid\[\]\) from public/i
    );
    expect(sql).toMatch(
      /grant execute on function public\.product_sales_counts\(uuid\[\]\) to anon, authenticated, service_role/i
    );
  });
});
