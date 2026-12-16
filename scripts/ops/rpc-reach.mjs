import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const ALLOWED_HOST = 'ktulbezgvsefmfsmqvdx.supabase.co';
const env = {};
for (const l of fs.readFileSync('.env.sandbox', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
if (new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname !== ALLOWED_HOST) { console.error('ARRET'); process.exit(1); }
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const fake = '00000000-0000-0000-0000-000000000000';
const calls = [
  ['assert_server_only_context', {}],
  ['confirm_full_payment', { p_payment_id: fake, p_transaction_reference: 'TEST', p_payment_method: 'test' }],
  ['confirm_deposit_payment', { p_payment_id: fake, p_transaction_reference: 'TEST', p_payment_method: 'test' }],
  ['restore_order_stock', { p_order_id: fake }],
  ['update_delivery_status', { p_delivery_id: fake, p_new_status: 'accepted', p_note: null }],
];
for (const [fn, args] of calls) {
  const { data, error } = await anon.rpc(fn, args);
  console.log(fn, '=>', error ? `${error.code || ''} ${error.message}` : 'OK ' + JSON.stringify(data));
}
