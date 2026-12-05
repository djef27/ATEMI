import fs from 'fs';
import path from 'path';

describe('checkout order RPC JSONB type migration', () => {
  it('types the full-payment literal before passing it to polymorphic to_jsonb', () => {
    const migration = fs.readFileSync(
      path.join(
        process.cwd(),
        'supabase/migrations/20261205090000_fix_order_payment_jsonb_type.sql'
      ),
      'utf8'
    );

    expect(migration).toContain("to_jsonb(''full_payment'')");
    expect(migration).toContain("to_jsonb(''full_payment''::text)");
    expect(migration).toContain('pg_get_functiondef(v_function)');
    expect(migration).toContain('refusing to patch');
  });
});
