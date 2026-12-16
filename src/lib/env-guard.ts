/**
 * Phase 7 Étape 0 — partage de la garde ATEMI_E2E.
 *
 * E2E/live-data tests must never run against the shared (production-target)
 * Supabase project. The guard accepts only:
 *  - local hosts (localhost, 127.0.0.1, [::1]), or
 *  - the dedicated sandbox project host (ktulbezgvsefmfsmqvdx.supabase.co).
 * Anything else (production host, empty URL, malformed URL, unknown domain,
 * or any host containing "sandbox" broadly without being the exact sandbox host)
 * is refused.
 *
 * Whitelist explicite (pas de liste noire) : seule correspondance exacte avec
 * ktulbezgvsefmfsmqvdx.supabase.co est acceptée hors localhost.
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const SANDBOX_HOST = 'ktulbezgvsefmfsmqvdx.supabase.co';

export function isAllowedE2eSupabaseHost(url: string): boolean {
  if (!url) return false;
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  if (LOCAL_HOSTS.has(host)) return true;
  if (host === SANDBOX_HOST) return true;
  return false;
}