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
 * E2E runner, and then refuses any non-local, non-sandbox host.
 */
if (process.env.ATEMI_E2E === '1') {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    host = '';
  }
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  const SANDBOX_HOSTS = new Set(['ktulbezgvsefmfsmqvdx.supabase.co']);
  const isSandbox = /sandbox/i.test(host) || SANDBOX_HOSTS.has(host);
  if (!isLocal && !isSandbox) {
    throw new Error(
      `[ATEMI_E2E] Refus de démarrer: NEXT_PUBLIC_SUPABASE_URL pointe vers "${host || 'URL invalide'}". ` +
        'Les tests E2E exigent un Supabase local (supabase start) ou un projet sandbox isolé.'
    );
  }
}
