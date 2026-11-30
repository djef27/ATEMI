interface ImageLoaderProps {
  src: string;
  width: number;
  quality?: number;
}

const ALLOWED_PHOTO_HOSTS = new Set(['images.unsplash.com', 'images.pexels.com']);
const SUPABASE_HOST_SUFFIX = '.supabase.co';
const REJECTION_MESSAGE = 'Remote image host is not allowed';

/**
 * Custom `next/image` loader.
 *
 * Local/relative assets keep their exact `src` (no artificial query string).
 * Remote product media lives in Supabase Storage, which is already a CDN:
 * proxying those URLs through `/_next/image` adds latency and can fail with
 * "upstream image response timed out" when Supabase is cold, so allowed remote
 * URLs are returned directly.
 *
 * Remote hosts are restricted to Unsplash, Pexels and the project's Supabase
 * host (or any `*.supabase.co` host when the project URL is not configured, so
 * local development keeps working). Non-http(s) schemes and unknown hosts are
 * rejected with a generic error to avoid leaking source details.
 */
function configuredSupabaseHost(): string | null {
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!configured) return null;

  try {
    return new URL(configured).hostname.toLowerCase();
  } catch {
    // A malformed app URL must not turn the fallback allowlist into a blanket
    // allowlist; fall back to the Supabase suffix rule below.
    return null;
  }
}

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_PHOTO_HOSTS.has(host)) return true;

  const configured = configuredSupabaseHost();
  if (configured) return host === configured;

  return host.length > SUPABASE_HOST_SUFFIX.length && host.endsWith(SUPABASE_HOST_SUFFIX);
}

export default function imageLoader({ src, width, quality }: ImageLoaderProps): string {
  const targetWidth = Number.isFinite(width) && width > 0 ? Math.round(width) : 1080;
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(src);
  const isProtocolRelative = src.startsWith('//');

  if (!hasScheme && !isProtocolRelative) {
    return src;
  }

  let url: URL;
  try {
    url = new URL(isProtocolRelative ? `https:${src}` : src);
  } catch {
    // Malformed URL: let the browser report it rather than crashing render.
    return src;
  }

  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !isAllowedHost(url.hostname)) {
    throw new Error(REJECTION_MESSAGE);
  }

  if (ALLOWED_PHOTO_HOSTS.has(url.hostname.toLowerCase())) {
    url.searchParams.set('w', String(targetWidth));
    url.searchParams.set('q', String(quality ?? 75));
    if (url.hostname.toLowerCase() === 'images.unsplash.com') {
      url.searchParams.set('auto', 'format');
    }
    return url.toString();
  }

  // Supabase Storage supports `width` for image transformations and ignores it
  // otherwise. Next.js uses the returned URLs to build its `srcset`.
  url.searchParams.set('width', String(targetWidth));
  return url.toString();
}
