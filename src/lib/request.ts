import type { NextRequest } from 'next/server';
import { isIP } from 'node:net';

/**
 * Resolves the client IP used as a rate-limit bucket key.
 *
 * Trust only Vercel's platform-provided client IP header, and only when the
 * runtime actually is Vercel (`VERCEL === '1'`). Any other platform falls back
 * to the anonymous bucket: a client can set `x-vercel-forwarded-for` itself,
 * so trusting it there would let a caller rotate rate-limit buckets at will.
 * Do not infer which hop in `x-forwarded-for` is trusted: that depends on the
 * deployment proxy. A comma-separated header is not a single IP and is rejected.
 */
export function getClientIp(request: Pick<NextRequest, 'headers'>): string {
  if (process.env.VERCEL !== '1') return 'anonymous';

  const vercelForwardedFor = request.headers.get('x-vercel-forwarded-for')?.trim();
  return vercelForwardedFor && isIP(vercelForwardedFor)
    ? vercelForwardedFor
    : 'anonymous';
}
