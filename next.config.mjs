/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Phase 4 §4.3: default Next.js optimizer (no custom loader — with a
    // custom loader the /_next/image endpoint 404s in this Next version,
    // and the previous loader's `?width=` was ignored by Supabase's object
    // endpoint, serving 340 KB originals at ~380 px). remotePatterns is the
    // allowlist: only Supabase Storage public objects are optimizable;
    // every other remote host is rejected by the optimizer.
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        {
          key: 'Content-Security-Policy',
          value: [
            "default-src 'self'",
            "object-src 'none'",
            "script-src 'self' 'unsafe-inline' blob: https://cdn.kkiapay.me" + (process.env.NODE_ENV !== 'production' ? " 'unsafe-eval'" : '') + (process.env.VERCEL_ENV === 'preview' ? ' https://vercel.live' : ''),
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "img-src 'self' data: blob: https://*.supabase.co",
            "font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com",
            "connect-src 'self' https://*.supabase.co https://*.kkiapay.me",
            "frame-src 'self' https://widget-v3.kkiapay.me https://*.kkiapay.me",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
          ].join('; '),
        },
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=31536000; includeSubDomains; preload',
        },
        {
          key: 'Cross-Origin-Opener-Policy',
          value: 'same-origin',
        },
        {
          key: 'Cross-Origin-Resource-Policy',
          value: 'same-origin',
        },
        {
          key: 'X-Content-Type-Options',
          value: 'nosniff',
        },
        {
          key: 'X-Frame-Options',
          value: 'DENY',
        },
        {
          key: 'Referrer-Policy',
          value: 'strict-origin-when-cross-origin',
        },
        {
          key: 'Permissions-Policy',
          value: 'camera=(), microphone=(), geolocation=()',
        },
      ],
    },
  ],
};

export default nextConfig;