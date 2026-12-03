import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/**
 * Remove a stale Next.js build cache.
 *
 * Interrupted dev servers can leave `.next` with a build manifest that points
 * at vendor chunks that no longer exist (for example
 * `Cannot find module './vendor-chunks/@supabase.js'`). Starting from a clean
 * cache is the reliable fix.
 */
const nextCache = fileURLToPath(new URL('../.next', import.meta.url));

await rm(nextCache, { recursive: true, force: true });
console.log(`Removed ${nextCache}`);
