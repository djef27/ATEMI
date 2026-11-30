import fs from 'fs';
import path from 'path';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('BIZ-003 / BIZ-004 — réservation et restauration atomique du stock', () => {
  it('prépare reserved_until et une libération automatique des réservations expirées', () => {
    const sql = read('supabase/migrations/20261130140000_phase3_business_invariants.sql');
    const section = sql.slice(sql.indexOf('BIZ-003 / BIZ-004'));

    expect(section).toMatch(/ADD COLUMN IF NOT EXISTS reserved_until timestamptz/i);
    expect(section).toMatch(/CREATE OR REPLACE FUNCTION public\.release_expired_order_reservations/i);
    expect(section).toMatch(/reserved_until\s*<=\s*now\(\)/i);
    expect(section).toMatch(/FOR UPDATE SKIP LOCKED/i);
    expect(section).toMatch(/interval '30 minutes'/i);
  });

  it('prépare une RPC de restauration tout ou rien avec FOR UPDATE et quantités précises', () => {
    const sql = read('supabase/migrations/20261130140000_phase3_business_invariants.sql');
    const functionBody = sql.slice(sql.indexOf('FUNCTION public.restore_order_stock'));

    expect(functionBody).toMatch(/FOR UPDATE/i);
    expect(functionBody).toMatch(/RAISE EXCEPTION/i);
    expect(functionBody).toMatch(/stock_restored_at/i);
    expect(functionBody).toMatch(/restored_quantity/i);
    expect(functionBody).toMatch(/stock\s*=\s*stock\s*\+/i);
  });
});
