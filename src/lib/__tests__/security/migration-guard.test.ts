import fs from 'fs';
import path from 'path';

/**
 * Garde STATIQUE sur la migration Phase 2 préparée localement.
 *
 * Ce test vérifie uniquement la présence des garde-fous dans le fichier SQL.
 * Il ne prouve PAS que la migration a été appliquée ni qu'elle fonctionne en
 * base : l'exécution restera NON VÉRIFIÉE sans base de test autorisée.
 */
const MIGRATION_PATH =
  'supabase/migrations/20261130120000_phase2_rls_role_hardening.sql';
const absolutePath = path.join(process.cwd(), MIGRATION_PATH);
const readSql = () => fs.readFileSync(absolutePath, 'utf8');

describe('garde statique — migration Phase 2 préparée (NON APPLIQUÉE)', () => {
  it('le fichier SQL préparé existe', () => {
    expect(fs.existsSync(absolutePath)).toBe(true);
  });

  it('commence par l’avertissement de non-application et d’autorisation', () => {
    expect(readSql().trimStart()).toMatch(
      /^--\s*MIGRATION NON APPLIQUÉE — application nécessitant autorisation explicite du propriétaire/
    );
  });

  it('AUTH-001 : trigger BEFORE INSERT OR UPDATE sur profiles protège role/is_active', () => {
    const sql = readSql();
    expect(sql).toMatch(/CREATE\s+TRIGGER\s+trg_profiles_role_guard/i);
    expect(sql).toMatch(/BEFORE\s+INSERT\s+OR\s+UPDATE\s+ON\s+public\.profiles/i);
    expect(sql).toMatch(/NEW\.role\s*:=\s*'customer'::public\.app_role/i);
    expect(sql).toMatch(/NEW\.is_active\s*:=\s*true/i);
    expect(sql).toMatch(/NEW\.role\s+IS\s+DISTINCT\s+FROM\s+OLD\.role/i);
    expect(sql).toMatch(/NEW\.is_active\s+IS\s+DISTINCT\s+FROM\s+OLD\.is_active/i);
    expect(sql).toMatch(/REVOKE\s+UPDATE\s*\(role,\s*is_active\)/i);
  });

  it('DB-001 : confirm_deposit_payment est retiré aux rôles clients et gardé pour service_role', () => {
    const sql = readSql();
    expect(sql).toMatch(
      /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.confirm_deposit_payment\([^)]*\)\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i
    );
    expect(sql).toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.confirm_deposit_payment\([^)]*\)\s+TO\s+service_role/i);
    expect(sql).toMatch(/assert_server_only_context/i);
    expect(sql).toMatch(/auth\.uid\(\)\s+IS\s+NOT\s+NULL/i);
  });

  it('DB-002 : update_delivery_status est retiré aux rôles clients avec contrôle interne du caller', () => {
    const sql = readSql();
    expect(sql).toMatch(
      /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.update_delivery_status\([^)]*\)\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i
    );
    expect(sql).toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.update_delivery_status\([^)]*\)\s+TO\s+service_role/i);
    expect(sql).toMatch(/public\.is_admin\(\)/i);
    expect(sql).toMatch(/public\.is_driver\(\)/i);
    expect(sql).toMatch(/assert_delivery_status_caller/i);
    expect(sql).toMatch(/d\.driver_id\s*=\s*dr\.id/i);
    expect(sql).toMatch(/dr\.profile_id\s*=\s*auth\.uid\(\)/i);
  });

  it('DB-003 : l’ancienne create_order est identifiée via pg_proc et réservée à service_role', () => {
    const sql = readSql();
    expect(sql).toMatch(/pg_proc/i);
    expect(sql).toMatch(/pg_get_function_identity_arguments/i);
    expect(sql).toMatch(/pronargs\s*=\s*10/i);
    expect(sql).toMatch(/'create_order'/i);
    expect(sql).toMatch(/TO\s+service_role/i);
  });

  it('DB-004 : helpers utilisent le statut actif du vendeur et du chauffeur lié', () => {
    const sql = readSql();
    expect(sql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.get_my_vendor_id/i);
    expect(sql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.is_driver/i);
    expect(sql).toMatch(/v\.status\s*=\s*'active'/i);
    expect(sql).toMatch(/FROM\s+public\.drivers\s+d\s+JOIN\s+public\.profiles\s+p\s+ON\s+p\.id\s*=\s*d\.profile_id/i);
    expect(sql).toMatch(/d\.profile_id\s*=\s*auth\.uid\(\)/i);
    expect(sql).toMatch(/d\.status\s*=\s*'active'/i);
    expect(sql).toMatch(/p\.is_active\s*=\s*true/i);
    expect(sql).not.toMatch(/role\s*=\s*'driver'/i);
  });

  it('DB-005 : les fonctions SECURITY DEFINER de notification/préparation sont révoquées', () => {
    const sql = readSql();
    for (const name of [
      'prepare_order_notifications',
      'prepare_vendor_order_notification',
      'prepare_admin_order_notification',
      'create_delivery_when_ready',
      'trigger_order_notifications',
    ]) {
      expect(sql).toContain(name);
    }
    expect(sql).toMatch(/REVOKE\s+ALL\s+ON\s+FUNCTION\s+%s\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i);
  });

  it('DB-006 : get_order_by_email(text,text) est retiré à anon et authenticated', () => {
    const sql = readSql();
    expect(sql).toMatch(
      /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.get_order_by_email\(TEXT,\s*TEXT\)\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i
    );
    expect(sql).toMatch(
      /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.get_order_by_email\(TEXT,\s*TEXT\)\s+TO\s+service_role/i
    );
    expect(sql).toMatch(/has_function_privilege\('anon'/i);
  });

  it('DB-007 : aucune policy anon INSERT sur vendors, inscription renvoyée à une route serveur', () => {
    const sql = readSql();
    expect(sql).not.toMatch(/CREATE\s+POLICY/i);
    expect(sql).toMatch(/vendors/i);
    expect(sql).toMatch(/rate.?limit/i);
    expect(sql).toMatch(/Phase 3/i);
  });

  it('chaque fonction SECURITY DEFINER ajoutée a un search_path figé', () => {
    const sql = readSql();
    expect(sql).toMatch(/SECURITY\s+DEFINER/i);
    expect((sql.match(/SET\s+search_path\s*=\s*''/gi) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('reste non destructrice et idempotente', () => {
    const sql = readSql();
    expect(sql).toMatch(/DROP\s+TRIGGER\s+IF\s+EXISTS/i);
    expect(sql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION/i);
    expect(sql).toMatch(/to_regprocedure/i);
    expect(sql).not.toMatch(/^\s*(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM|UPDATE\s+public\.)/im);
  });
});
