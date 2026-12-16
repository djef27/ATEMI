import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ALLOWED_HOST = 'ktulbezgvsefmfsmqvdx.supabase.co';
const envPath = path.resolve(process.cwd(), '.env.sandbox');
if (!fs.existsSync(envPath)) { console.error('.env.sandbox introuvable'); process.exit(1); }

const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

let host = '';
try { host = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname; } catch {}
if (host !== ALLOWED_HOST) {
  console.error('ARRET : hote different du sandbox autorise. Aucune requete envoyee.');
  process.exit(1);
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!anonKey || !serviceKey) { console.error('Cles manquantes'); process.exit(1); }

const mk = (key) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const service = mk(serviceKey);

const roleDefs = [
  ['clientA', 'RLS_CLIENT_A'], ['clientB', 'RLS_CLIENT_B'],
  ['vendorA', 'RLS_VENDOR_A'], ['vendorB', 'RLS_VENDOR_B'], ['admin', 'RLS_ADMIN'],
];

const clients = { anon: mk(anonKey) };
const skipped = [];
for (const [name, prefix] of roleDefs) {
  const email = env[`${prefix}_EMAIL`], password = env[`${prefix}_PASSWORD`];
  if (!email || !password) { skipped.push(`${name} (identifiants absents)`); continue; }
  const c = mk(anonKey);
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) { skipped.push(`${name} (connexion refusee: ${error.message})`); continue; }
  clients[name] = c;
}

const res = await fetch(`${url}/rest/v1/`, {
  headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
});
if (!res.ok) { console.error('Decouverte du schema impossible, HTTP ' + res.status); process.exit(1); }
const spec = await res.json();
const tables = Object.keys(spec.definitions || {}).sort();
const rpcs = Object.keys(spec.paths || {}).filter((p) => p.startsWith('/rpc/')).map((p) => p.slice(5)).sort();

const SENSITIVE = /order|payment|address|profile|customer|user|transaction|wallet|message|notification|session|checkout|invoice|account|payout|vendor/i;
const rowsOf = async (client, table) => {
  const { data, error } = await client.from(table).select('*').limit(500);
  if (error) return { error: error.code || error.message, rows: [] };
  return { rows: data || [] };
};
const keyOf = (row) => (row.id !== undefined ? String(row.id) : JSON.stringify(row));

const lines = [];
const findings = [];
lines.push('# Résultats RLS automatiques (lecture seule, sandbox)');
lines.push(`Date : ${new Date().toISOString()}`);
lines.push(`Rôles testés : anon, ${Object.keys(clients).filter((k) => k !== 'anon').join(', ') || 'aucun'}`);
if (skipped.length) lines.push(`Rôles ignorés : ${skipped.join('; ')}`);
lines.push('');
lines.push('| Table | Sensible ? | service | anon | clientA | clientB | recouvr. A/B client | vendorA | vendorB | recouvr. A/B vendeur |');
lines.push('|---|---|---|---|---|---|---|---|---|---|');

const fmt = (r) => (r.error ? `ERR ${r.error}` : String(r.rows.length));
for (const t of tables) {
  const { count } = await service.from(t).select('*', { count: 'exact', head: true });
  const out = {};
  for (const name of Object.keys(clients)) out[name] = await rowsOf(clients[name], t);
  const overlap = (a, b) => {
    if (!out[a] || !out[b] || out[a].error || out[b].error) return 'n/a';
    const sa = new Set(out[a].rows.map(keyOf));
    return String(out[b].rows.filter((r) => sa.has(keyOf(r))).length);
  };
  const oc = overlap('clientA', 'clientB');
  const ov = overlap('vendorA', 'vendorB');
  const sens = SENSITIVE.test(t);
  lines.push(`| ${t} | ${sens ? 'oui' : 'non'} | ${count ?? '?'} | ${fmt(out.anon)} | ${out.clientA ? fmt(out.clientA) : '-'} | ${out.clientB ? fmt(out.clientB) : '-'} | ${oc} | ${out.vendorA ? fmt(out.vendorA) : '-'} | ${out.vendorB ? fmt(out.vendorB) : '-'} | ${ov} |`);
  if (sens && !out.anon.error && out.anon.rows.length > 0) findings.push(`P0 à examiner : table sensible « ${t} » lisible par anonyme (${out.anon.rows.length} lignes)`);
  if (sens && oc !== 'n/a' && Number(oc) > 0) findings.push(`P0 à examiner : « ${t} » : ${oc} ligne(s) communes entre client A et client B`);
  if (sens && ov !== 'n/a' && Number(ov) > 0) findings.push(`À examiner : « ${t} » : ${ov} ligne(s) communes entre vendeur A et vendeur B`);
}

lines.push('');
lines.push('## Points à examiner');
lines.push(findings.length ? findings.map((f) => `- ${f}`).join('\n') : '- Aucun recouvrement détecté sur les tables jugées sensibles par leur nom.');
lines.push('');
lines.push('## Fonctions RPC à revoir manuellement (non appelées par ce script)');
lines.push(rpcs.length ? rpcs.map((r) => `- ${r}`).join('\n') : '- aucune');
lines.push('');
lines.push("Limites : lecture seule ; un recouvrement n'est pas toujours une faille (données publiques normales) ; l'absence de recouvrement ne prouve pas que les écritures sont protégées.");

fs.mkdirSync(path.resolve('docs/qa'), { recursive: true });
fs.writeFileSync(path.resolve('docs/qa/RLS_RESULTS_AUTO.md'), lines.join('\n'));
console.log(lines.join('\n'));
