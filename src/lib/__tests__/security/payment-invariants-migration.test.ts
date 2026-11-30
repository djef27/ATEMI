import * as fs from 'fs';
import * as path from 'path';

/**
 * PAY-003: static guard for the NEW, NOT APPLIED migration.
 * Runtime verification requires an authorized test database and is explicitly
 * NOT performed here.
 */
describe('PAY-003 — confirm_deposit_payment amount invariant migration (static only)', () => {
  const migrationPath = path.join(
    process.cwd(),
    'supabase/migrations/20261130131000_phase2_payment_invariants.sql'
  );

  it('provides the new migration file with the deposit amount guard', () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
    const sql = fs.readFileSync(migrationPath, 'utf-8');

    expect(sql).toMatch(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION[\s\S]*confirm_deposit_payment/i);
    expect(sql).toMatch(/v_payment\.amount\s*<>\s*v_order\.deposit_amount/i);
    expect(sql).toMatch(/RAISE\s+EXCEPTION/i);
    expect(sql).toMatch(/v_payment\.amount\s*<>\s*floor\(v_payment\.amount\)/i);

    const guardIndex = sql.search(/v_payment\.amount\s*<>\s*v_order\.deposit_amount/i);
    const paidTransition = sql.search(/update\s+public\.payments[\s\S]*?status\s*=\s*'paid'/i);
    expect(guardIndex).toBeGreaterThan(-1);
    expect(paidTransition).toBeGreaterThan(guardIndex);
    expect(sql.toLowerCase()).toContain('for update');
    expect(sql).toContain('SECURITY DEFINER');
  });
});
