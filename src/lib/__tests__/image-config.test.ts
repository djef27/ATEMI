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

  // Phase 5 §3.1: restore the security assertions lost with the deleted
  // custom loader's test suite, evaluated against the remotePatterns
  // allowlist that now enforces them inside the optimizer.
  const hostnamePattern = config.match(/hostname:\s*'([^']+)'/)?.[1] ?? '';
  const pathnamePattern = config.match(/pathname:\s*'([^']+)'/)?.[1] ?? '';
  const hostSuffix = hostnamePattern.replace(/^\*\./, '.');
  const pathPrefix = pathnamePattern.replace(/\*\*$/, '');
  const allowed = (raw: string): boolean => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return false;
    }
    if (url.protocol !== 'https:') return false;
    if (!url.hostname.toLowerCase().endsWith(hostSuffix)) return false;
    return url.pathname.startsWith(pathPrefix);
  };

  it.each([
    'https://images.unsplash.com/photo-123',
    'https://images.pexels.com/photos/123/pexels-photo.png',
    'https://evil.example.com/photo.png',
    'http://images.unsplash.com.evil.test/photo.png',
    'https://project-one.supabase.co.evil.test/img.png',
    'https://hmjvjepmnvtoabddsxeu.supabase.co/storage/v1/object/private/x.png',
    'ftp://images.unsplash.com/photo.png',
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz4=',
  ])('rejects non-allowlisted remote source %s', (src) => {
    expect(allowed(src)).toBe(false);
  });

  it('accepts Supabase Storage public objects on any supabase.co project host', () => {
    expect(allowed('https://project-one.supabase.co/storage/v1/object/public/product-media/a/b.png')).toBe(true);
    expect(allowed('https://hmjvjepmnvtoabddsxeu.supabase.co/storage/v1/object/public/product-media/a/b.png?width=384')).toBe(true);
  });
});
