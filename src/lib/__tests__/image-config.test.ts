import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Phase 4 §4.3: image optimization moved from the custom loader
// (src/lib/image-loader.ts, deleted) to the default Next.js optimizer.
// The custom loader appended ?width= to Supabase object URLs, which that
// endpoint ignores (verified: identical 340 KB payload), and with a custom
// loader configured the /_next/image endpoint itself 404s. remotePatterns
// is now the host allowlist.
describe('image optimization config (Phase 4 §4.3)', () => {
  const config = readFileSync(join(process.cwd(), 'next.config.mjs'), 'utf8');

  it('uses the default optimizer (no custom loaderFile)', () => {
    expect(config).not.toMatch(/loaderFile/);
    expect(config).not.toMatch(/loader:\s*'custom'/);
  });

  it('only allows Supabase Storage public objects as remote images', () => {
    expect(config).toMatch(/protocol:\s*'https'/);
    expect(config).toMatch(/hostname:\s*'\*\.supabase\.co'/);
    expect(config).toMatch(/pathname:\s*'\/storage\/v1\/object\/public\/\*\*'/);
  });

  it('negotiates AVIF then WebP', () => {
    expect(config).toMatch(/formats:\s*\['image\/avif',\s*'image\/webp'\]/);
  });
});
