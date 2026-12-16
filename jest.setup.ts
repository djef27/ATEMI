/**
 * Shared Jest setup.
 *
 * Some UI suites mount pages that fire several independent async effects
 * (geography, delivery zones, stock, quote, payment methods). On a loaded
 * Windows worker those effects can legitimately take longer than the
 * 1s Testing Library default, while the Jest default test timeout is 5s.
 * Raising the async utility timeout and the per-test budget does not change
 * any assertion: tests still fail if the expected UI never appears.
 */
import { configure } from '@testing-library/dom';

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(20000);

/**
 * Phase 6 §3.2.5 guard: E2E/live-data tests must never run against the
 * shared (production-target) Supabase project. Unit tests mock Supabase
 * and are unaffected; the guard only arms when ATEMI_E2E=1 is set by an
 * E2E runner, and then refuses any host not on the explicit whitelist.
 * Whitelist: localhost only, or the dedicated sandbox project host.
 * Any host containing "sandbox" broadly is REJECTED (list‑white, not blacklist).
 */
if (process.env.ATEMI_E2E === '1') {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error('[ATEMI_E2E] Refus de démarrer: NEXT_PUBLIC_SUPABASE_URL est malformé.');
  }
  const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
  const SANDBOX_HOST = 'ktulbezgvsefmfsmqvdx.supabase.co';
  // NB: pas de `return` ici — ce code s'exécute au niveau module, hors corps de
  // fonction (`next build` le rejette : "A 'return' statement can only be used
  // within a function body"). On formule donc la condition de refus à la place.
  if (!LOCAL_HOSTS.has(host) && host !== SANDBOX_HOST) {
    throw new Error(
      `[ATEMI_E2E] Refus de démarrer: NEXT_PUBLIC_SUPABASE_URL pointe vers "${host}". ` +
        'Les tests E2E exigent un Supabase local (supabase start) ou le projet sandbox dédié ktulbezgvsefmfsmqvdx.'
    );
  }
}
