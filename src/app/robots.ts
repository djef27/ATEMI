import type { MetadataRoute } from 'next';
import { getAppUrl } from '@/lib/app-url';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Both spellings are listed explicitly: some crawlers/collectors match
        // the pattern literally instead of treating it as a prefix.
        disallow: [
          '/admin', '/admin/',
          '/vendor', '/vendor/',
          '/api', '/api/',
          '/mobile-preview', '/mobile-preview/',
          '/checkout', '/checkout/',
          '/cart', '/cart/',
          '/paiement', '/paiement/',
          '/recu', '/recu/',
          '/confirmation', '/confirmation/',
          '/mon-compte', '/mon-compte/',
          '/mes-commandes', '/mes-commandes/',
          '/suivi', '/suivi/',
        ],
      },
    ],
    sitemap: `${getAppUrl()}/sitemap.xml`,
  };
}
