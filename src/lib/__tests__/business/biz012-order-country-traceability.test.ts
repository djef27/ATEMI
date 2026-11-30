import fs from 'fs';
import path from 'path';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('BIZ-012 — traçabilité du pays de la commande au paiement', () => {
  it('le schéma préparé ajoute orders.country et une RPC de création avec pays', () => {
    const sql = read('supabase/migrations/20261130140000_phase3_business_invariants.sql');

    expect(sql).toMatch(/ALTER TABLE public\.orders[\s\S]*?ADD COLUMN IF NOT EXISTS country text/i);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.create_order_with_country/i);
    expect(sql).toMatch(/p_country\s+text\s+DEFAULT 'BJ'/i);
    expect(sql).toMatch(/UPDATE public\.orders[\s\S]*?SET country = v_country/i);
  });

  it('le reçu expose le pays enregistré et /paiement le préfère au paramètre d’URL', () => {
    const sql = read('supabase/migrations/20261130140000_phase3_business_invariants.sql');
    expect(sql).toMatch(/'country'\s*,\s*v_order\.country/i);

    const page = read('src/app/paiement/page.tsx');
    expect(page).toMatch(/isSupportedPaymentCountry\(receipt\??\.country\)/);
    expect(page).toMatch(/country:\s*resolvedCountry/);
    expect(page).toContain("rpc('get_order_receipt'");
  });
});
