import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const env = {};
for (const l of fs.readFileSync('.env.sandbox', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
if (new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname !== 'ktulbezgvsefmfsmqvdx.supabase.co') { console.error('ARRET'); process.exit(1); }
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
for (const [fn, args] of [['claim_pending_whatsapp_notifications', { p_limit: 1 }], ['release_expired_order_reservations', {}]]) {
  const { data, error } = await anon.rpc(fn, args);
  console.log(fn, '=>', error ? `${error.code || ''} ${error.message}` : 'OK ' + JSON.stringify(data).slice(0, 120));
}
