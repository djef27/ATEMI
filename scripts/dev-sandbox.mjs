import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sandboxEnvPath = path.join(projectRoot, '.env.sandbox.local');
const allowedVariables = new Set([
  'NEXT_PUBLIC_SUPABASE_SANDBOX_URL',
  'NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY',
  'SUPABASE_SANDBOX_SERVICE_ROLE_KEY',
  'SASPAY_API_KEY_SANDBOX',
  'SASPAY_WEBHOOK_SECRET',
]);
const environmentFilePaths = [
  '.env',
  '.env.local',
  '.env.development',
  '.env.development.local',
  '.env.production',
  '.env.production.local',
].map((file) => path.join(projectRoot, file));

function parseEnvironmentFile(filePath, { allowUnknown = false } = {}) {
  const values = new Map();
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);

  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) {
      if (allowUnknown) continue;
      throw new Error(`Invalid environment entry at ${path.basename(filePath)}:${index + 1}.`);
    }

    const [, name, rawValue] = match;
    if (!allowUnknown && !allowedVariables.has(name)) {
      throw new Error(`Unsupported variable ${name} in .env.sandbox.local.`);
    }

    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values.set(name, value);
  }

  return values;
}

function getSandboxConfiguration() {
  if (!existsSync(sandboxEnvPath)) {
    throw new Error(
      'Missing .env.sandbox.local. Create it from .env.sandbox.example and set the local Supabase credentials.'
    );
  }

  const config = parseEnvironmentFile(sandboxEnvPath);
  for (const name of [
    'NEXT_PUBLIC_SUPABASE_SANDBOX_URL',
    'NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY',
    'SUPABASE_SANDBOX_SERVICE_ROLE_KEY',
  ]) {
    if (!config.get(name)) {
      throw new Error(`Missing ${name} in .env.sandbox.local.`);
    }
  }

  let supabaseUrl;
  try {
    supabaseUrl = new URL(config.get('NEXT_PUBLIC_SUPABASE_SANDBOX_URL'));
  } catch {
    throw new Error('NEXT_PUBLIC_SUPABASE_SANDBOX_URL is invalid.');
  }

  if (
    supabaseUrl.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(supabaseUrl.hostname) ||
    supabaseUrl.pathname !== '/' ||
    supabaseUrl.search ||
    supabaseUrl.hash
  ) {
    throw new Error('Sandbox development only allows a local Supabase URL.');
  }

  const sandboxApiKey = config.get('SASPAY_API_KEY_SANDBOX');
  if (sandboxApiKey && !sandboxApiKey.startsWith('sk_test_')) {
    throw new Error('SASPAY_API_KEY_SANDBOX must use a Sandbox key.');
  }

  return config;
}

async function verifyLocalDatabase(config) {
  const baseUrl = config.get('NEXT_PUBLIC_SUPABASE_SANDBOX_URL');
  const serviceRoleKey = config.get('SUPABASE_SANDBOX_SERVICE_ROLE_KEY');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  try {
    for (const table of ['payments', 'saspay_checkout_sessions']) {
      const response = await fetch(
        `${baseUrl}/rest/v1/${table}?select=id&limit=0`,
        {
          headers: {
            apikey: serviceRoleKey,
            authorization: `Bearer ${serviceRoleKey}`,
          },
          signal: controller.signal,
        }
      );
      if (!response.ok) {
        throw new Error(
          `Local Supabase Sandbox is not ready: ${table} is unavailable (HTTP ${response.status}).`
        );
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Local Supabase Sandbox')) {
      throw error;
    }
    throw new Error('Could not verify the local Supabase Sandbox API.', { cause: error });
  } finally {
    clearTimeout(timeout);
  }
}

function buildSandboxEnvironment(config) {
  const env = { ...process.env };
  const sensitiveName = /^(NEXT_PUBLIC_SUPABASE|SUPABASE_|PAYMENT_|SASPAY_|KKIAPAY_|FEDAPAY_|WHATSAPP_|BREVO_|SMTP_|EMAIL_|RESEND_|SENDGRID_|MAILGUN_|TWILIO_|VONAGE_|UPSTASH_|CRON_SECRET|OPENAI_|ELEVENLABS_|TIKTOK_|FACEBOOK_|CONTENT_ENGINE_)/;

  for (const name of Object.keys(env)) {
    if (sensitiveName.test(name)) env[name] = '';
  }

  for (const filePath of environmentFilePaths) {
    if (!existsSync(filePath)) continue;
    for (const name of parseEnvironmentFile(filePath, { allowUnknown: true }).keys()) {
      env[name] = '';
    }
  }

  for (const [name, value] of config) env[name] = value;
  env.NEXT_PUBLIC_ATEMI_SUPABASE_ENV = 'sandbox';
  env.NEXT_PUBLIC_SUPABASE_URL = '';
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY = '';
  env.SUPABASE_SERVICE_ROLE_KEY = '';
  env.NODE_ENV = 'development';
  env.VERCEL_ENV = '';
  env.CONTEXT = '';
  env.PAYMENT_PROVIDER = 'saspay';
  env.SASPAY_MODE = 'sandbox';
  env.SASPAY_LIVE_ENABLED = 'false';
  env.SASPAY_API_KEY_LIVE = '';
  env.KKIAPAY_SANDBOX = 'true';
  env.WHATSAPP_PROVIDER = 'mock';
  env.BREVO_API_KEY = '';
  env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
  env.NEXT_PUBLIC_APP_NAME = 'Atémi';
  return env;
}

async function main() {
  const config = getSandboxConfiguration();
  await verifyLocalDatabase(config);

  const child = spawn(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'dev'],
    {
      cwd: projectRoot,
      env: buildSandboxEnvironment(config),
      stdio: 'inherit',
      shell: process.platform === 'win32',
    }
  );

  child.on('error', (error) => {
    console.error('Could not start the Next.js Sandbox server:', error.message);
    process.exitCode = 1;
  });
  child.on('exit', (code) => {
    process.exitCode = code ?? 1;
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Sandbox startup failed.');
  process.exitCode = 1;
});
