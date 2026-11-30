import fs from 'fs';
import path from 'path';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('BIZ-009 / PAY-009 — détection de l’échec d’un full_payment', () => {
  it('le reçu SQL interroge le dernier paiement quel que soit payment_type et expose payment_model', () => {
    const sql = read('supabase/migrations/20261130140000_phase3_business_invariants.sql');
    const functionBody = sql.slice(
      sql.indexOf('FUNCTION public.get_order_receipt')
    );

    expect(functionBody).toMatch(/SELECT[\s\S]*?FROM public\.payments p/i);
    expect(functionBody).not.toMatch(/p\.payment_type\s*=\s*'deposit'/i);
    expect(functionBody).toMatch(/ORDER BY p\.created_at DESC[\s\S]*?LIMIT 1/i);
    expect(functionBody).toMatch(/'payment_status'\s*,\s*v_payment_status/i);
    expect(functionBody).toMatch(/'payment_model'\s*,\s*v_order\.payment_model/i);
    expect(functionBody).toMatch(/'payment_type'\s*,\s*v_payment_type/i);
  });

  it('/paiement traite un payment_status failed comme un échec, même en full_payment', () => {
    const page = read('src/app/paiement/page.tsx');

    expect(page).toContain("get_order_receipt");
    expect(page).toContain("receipt.payment_status === 'failed'");
    expect(page).toContain("receipt.payment_model === 'full_payment'");
    expect(page).toMatch(/receipt\.payment_status\s*&&\s*receipt\.payment_status !== 'paid'/);
    expect(page).toMatch(/setPaymentState\('failed'\)/);
  });
});
