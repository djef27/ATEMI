import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import imageLoader from '../image-loader';

const SUPABASE_SRC =
  'https://hmjvjepmnvtoabddsxeu.supabase.co/storage/v1/object/public/product-media/abc/picture.png';
const REJECTION_MESSAGE = 'Remote image host is not allowed';

describe('imageLoader', () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  afterEach(() => {
    if (originalSupabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    }
  });

  it('returns local and relative assets untouched, without a width parameter', () => {
    expect(imageLoader({ src: '/images/placeholders/product.svg', width: 640 })).toBe(
      '/images/placeholders/product.svg'
    );
    expect(imageLoader({ src: './product.png?cache=1', width: 640 })).toBe(
      './product.png?cache=1'
    );
  });

  it('serves Supabase Storage URLs directly instead of proxying through /_next/image', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    const result = imageLoader({ src: SUPABASE_SRC, width: 800 });
    const url = new URL(result);
    const originalUrl = new URL(SUPABASE_SRC);

    expect(result).not.toContain('/_next/image');
    expect(url.origin + url.pathname).toBe(originalUrl.origin + originalUrl.pathname);
    expect(url.searchParams.get('width')).toBe('800');
  });

  it('rejects Unsplash URLs (host no longer allowlisted)', () => {
    expect(() =>
      imageLoader({ src: 'https://images.unsplash.com/photo-123', width: 640, quality: 80 })
    ).toThrow(REJECTION_MESSAGE);
  });

  it('rejects Pexels URLs (host no longer allowlisted)', () => {
    expect(() =>
      imageLoader({ src: 'https://images.pexels.com/photos/123/pexels-photo.png', width: 320 })
    ).toThrow(REJECTION_MESSAGE);
  });

  it('accepts only the exact configured Supabase host', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project-one.supabase.co';

    expect(() => imageLoader({ src: 'https://project-one.supabase.co/storage/img.png', width: 400 })).not.toThrow();
    expect(() => imageLoader({ src: SUPABASE_SRC, width: 400 })).toThrow(REJECTION_MESSAGE);
    expect(() =>
      imageLoader({ src: 'https://project-one.supabase.co.evil.test/img.png', width: 400 })
    ).toThrow(REJECTION_MESSAGE);
  });

  it.each([
    'https://evil.example.com/photo.png',
    'http://images.unsplash.com.evil.test/photo.png',
    '//evil.example.com/photo.png',
    'ftp://images.unsplash.com/photo.png',
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'blob:https://images.unsplash.com/1234',
  ])('rejects the forbidden image source %s with a generic error', (src) => {
    expect(() => imageLoader({ src, width: 640 })).toThrow(REJECTION_MESSAGE);
  });

  it('falls back to the original value for malformed URLs', () => {
    const src = 'https://exa mple.com/broken.png';

    expect(imageLoader({ src, width: 640 })).toBe(src);
  });

  it('only whitelists the Supabase host in the loader source (UX-39)', () => {
    const source = readFileSync(join(process.cwd(), 'src/lib/image-loader.ts'), 'utf8');

    expect(source).not.toMatch(/images\.unsplash\.com/);
    expect(source).not.toMatch(/images\.pexels\.com/);
    expect(source).not.toContain('ALLOWED_PHOTO_HOSTS');
    expect(source).toContain("const SUPABASE_HOST_SUFFIX = '.supabase.co'");
  });
});
