import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sandboxProject = path.join(root, 'supabase', 'sandbox-project');
const sandboxSupabase = path.join(sandboxProject, 'supabase');
const sandboxMigrations = path.join(sandboxSupabase, 'migrations');
const sourceMigrations = path.join(root, 'supabase', 'migrations');
const baselinePath = path.join(
  root,
  'supabase',
  'migration_backup',
  '20260827000000_initial_schema.sql'
);
const sandboxEnvPath = path.join(root, '.env.sandbox.local');

function redact(text) {
  return String(text || '')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted]')
    .replace(/\b(?:sb_publishable|sb_secret|sk_test|sk_live)_[A-Za-z0-9_-]+\b/g, '[redacted]');
}

function runSupabase(args) {
  const cliEntry = process.platform === 'win32'
    ? path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'supabase', 'dist', 'supabase.js')
    : null;
  if (cliEntry && !existsSync(cliEntry)) {
    throw new Error('Supabase CLI JavaScript entry point was not found in the global npm installation.');
  }

  const result = spawnSync(
    cliEntry ? process.execPath : 'supabase',
    [...(cliEntry ? [cliEntry] : []), '--workdir', sandboxProject, ...args],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
      timeout: 10 * 60 * 1000,
      windowsHide: true,
    }
  );

  if (result.error || result.status !== 0) {
    const details = redact([
      result.error?.message,
      result.stderr,
      result.stdout,
    ].filter(Boolean).join('\n')).trim();
    throw new Error(
      `Local Supabase command failed (${args[0]} ${args[1] || ''}).` +
      (details ? `\n${details}` : '')
    );
  }

  return result.stdout;
}

function ensureUnlinkedSandbox() {
  const linkedProjectPath = path.join(sandboxSupabase, '.temp', 'linked-project.json');
  if (existsSync(linkedProjectPath)) {
    throw new Error('Sandbox workdir contains remote link state; refusing to run.');
  }
}

function prepareMigrations() {
  if (!existsSync(baselinePath)) {
    throw new Error('Schema-only local baseline is missing.');
  }

  mkdirSync(sandboxMigrations, { recursive: true });
  const expectedMigrations = new Set(['20260827000000_initial_schema.sql']);
  copyGeneratedMigration(
    baselinePath,
    path.join(sandboxMigrations, '20260827000000_initial_schema.sql')
  );

  for (const name of readdirSync(sourceMigrations).filter((file) => file.endsWith('.sql'))) {
    expectedMigrations.add(name);
    copyGeneratedMigration(
      path.join(sourceMigrations, name),
      path.join(sandboxMigrations, name)
    );
  }

  for (const name of readdirSync(sandboxMigrations).filter((file) => file.endsWith('.sql'))) {
    if (!expectedMigrations.has(name)) {
      throw new Error(`Unexpected local migration ${name}; refusing to ignore it.`);
    }
  }
}

function copyGeneratedMigration(source, destination) {
  const sourceContents = readFileSync(source);
  if (existsSync(destination)) {
    if (!readFileSync(destination).equals(sourceContents)) {
      throw new Error(
        `Generated local migration ${path.basename(destination)} differs from its source; refusing to overwrite it.`
      );
    }
    return;
  }
  copyFileSync(source, destination);
}

function readExistingSasPayConfig() {
  const existing = new Map();
  if (!existsSync(sandboxEnvPath)) return existing;

  for (const line of readFileSync(sandboxEnvPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(SASPAY_API_KEY_SANDBOX|SASPAY_WEBHOOK_SECRET)\s*=\s*(.*)\s*$/);
    if (!match) continue;

    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    existing.set(match[1], value);
  }

  return existing;
}

function parseStatusEnvironment(output) {
  const values = new Map();
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;

    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
  return values;
}

function saveSandboxEnvironment(status) {
  const apiUrl = status.get('API_URL');
  const anonKey = status.get('ANON_KEY');
  const serviceRoleKey = status.get('SERVICE_ROLE_KEY');
  if (!apiUrl || !anonKey || !serviceRoleKey) {
    throw new Error('Local Supabase status did not return the expected API credentials.');
  }

  const parsedUrl = new URL(apiUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsedUrl.hostname)) {
    throw new Error('Local Supabase returned a non-local API URL; refusing to save it.');
  }

  const existingSasPay = readExistingSasPayConfig();
  const contents = [
    `NEXT_PUBLIC_SUPABASE_SANDBOX_URL=${apiUrl}`,
    `NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY=${anonKey}`,
    `SUPABASE_SANDBOX_SERVICE_ROLE_KEY=${serviceRoleKey}`,
    `SASPAY_API_KEY_SANDBOX=${existingSasPay.get('SASPAY_API_KEY_SANDBOX') || ''}`,
    `SASPAY_WEBHOOK_SECRET=${existingSasPay.get('SASPAY_WEBHOOK_SECRET') || ''}`,
    '',
  ].join('\n');

  writeFileSync(sandboxEnvPath, contents, { encoding: 'utf8', mode: 0o600 });
}

function verifyMigrationHistory(output) {
  if (!output.includes('20261206100000')) {
    throw new Error('SasPay migration is not present in the local migration history.');
  }
}

function verifySchema() {
  const query = `
    SELECT
      to_regclass('public.saspay_checkout_sessions') IS NOT NULL AS table_exists,
      to_regclass('public.payments') IS NOT NULL AS payments_exists,
      COALESCE((
        SELECT relrowsecurity
        FROM pg_class
        WHERE oid = to_regclass('public.saspay_checkout_sessions')
      ), false) AS rls_enabled,
      EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = to_regclass('public.saspay_checkout_sessions')
          AND contype = 'f'
          AND confrelid = to_regclass('public.payments')
      ) AS payment_foreign_key,
      (
        SELECT count(*)
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'saspay_checkout_sessions'
      ) AS column_count,
      (
        SELECT count(*)
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'saspay_checkout_sessions'
          AND (
            (column_name = 'id' AND data_type = 'uuid')
            OR (column_name = 'payment_id' AND data_type = 'uuid')
            OR (column_name = 'status' AND data_type = 'text')
            OR (column_name = 'created_at' AND data_type = 'timestamp with time zone')
          )
      ) AS expected_type_count,
      EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = to_regclass('public.saspay_checkout_sessions')
          AND conname = 'saspay_checkout_sessions_pkey'
          AND contype = 'p'
      ) AS primary_key_exists,
      EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = to_regclass('public.saspay_checkout_sessions')
          AND conname = 'saspay_checkout_description_unique'
          AND contype = 'u'
      ) AS description_unique,
      EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = to_regclass('public.saspay_checkout_sessions')
          AND conname = 'saspay_checkout_sessions_status_check'
          AND contype = 'c'
      ) AS status_check,
      (
        SELECT count(*)
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'saspay_checkout_sessions'
          AND indexname IN (
            'saspay_checkout_one_active_per_payment',
            'saspay_checkout_latest_payment_idx',
            'saspay_checkout_provider_transaction_idx'
          )
      ) AS expected_index_count,
      has_table_privilege('service_role', 'public.saspay_checkout_sessions', 'SELECT')
        AND has_table_privilege('service_role', 'public.saspay_checkout_sessions', 'INSERT')
        AND has_table_privilege('service_role', 'public.saspay_checkout_sessions', 'UPDATE')
        AS service_role_access,
      NOT has_table_privilege('anon', 'public.saspay_checkout_sessions', 'SELECT')
        AND NOT has_table_privilege('authenticated', 'public.saspay_checkout_sessions', 'SELECT')
        AS public_access_revoked,
      (
        SELECT count(*)
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'saspay_checkout_sessions'
      ) AS policy_count
  `;
  const output = runSupabase([
    'db',
    'query',
    '--local',
    '--output-format',
    'json',
    query,
  ]);
  const jsonStart = output.indexOf('{');
  if (jsonStart < 0) throw new Error('Local schema verification returned no JSON result.');

  let result;
  try {
    result = JSON.parse(output.slice(jsonStart));
  } catch {
    throw new Error('Local schema verification returned invalid JSON.');
  }

  const row = result.rows?.[0];
  if (
    !row ||
    row.table_exists !== true ||
    row.payments_exists !== true ||
    row.rls_enabled !== true ||
    row.payment_foreign_key !== true ||
    Number(row.column_count) !== 10 ||
    Number(row.expected_type_count) !== 4 ||
    row.primary_key_exists !== true ||
    row.description_unique !== true ||
    row.status_check !== true ||
    Number(row.expected_index_count) !== 3 ||
    row.service_role_access !== true ||
    row.public_access_revoked !== true ||
    Number(row.policy_count) !== 0
  ) {
    throw new Error('Local SasPay schema, RLS, indexes, or grants did not pass verification.');
  }

  return {
    columns: Number(row.column_count),
    typedColumns: Number(row.expected_type_count),
    indexes: Number(row.expected_index_count),
    policies: Number(row.policy_count),
    rls: row.rls_enabled,
    serviceRoleGranted: row.service_role_access,
    publicAccessRevoked: row.public_access_revoked,
  };
}

function main() {
  ensureUnlinkedSandbox();
  prepareMigrations();

  console.log('Starting isolated local Supabase Sandbox.');
  runSupabase(['start']);
  runSupabase(['migration', 'up', '--local']);

  const history = runSupabase(['migration', 'list', '--local']);
  verifyMigrationHistory(history);
  const schema = verifySchema();
  const status = parseStatusEnvironment(runSupabase(['status', '--output', 'env']));
  saveSandboxEnvironment(status);

  console.log(
    `Local Sandbox ready. SasPay migration verified; columns=${schema.columns}, ` +
    `typed_columns=${schema.typedColumns}, indexes=${schema.indexes}, ` +
    `policies=${schema.policies}, RLS=${schema.rls}, ` +
    `service_role=${schema.serviceRoleGranted}, public_access_revoked=${schema.publicAccessRevoked}.`
  );
  console.log('Local keys were saved to ignored .env.sandbox.local; their values were not printed.');
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Local Supabase Sandbox setup failed.');
  process.exitCode = 1;
}
