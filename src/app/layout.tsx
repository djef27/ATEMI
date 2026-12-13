import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/contexts/auth-context';
import { ToastProvider } from '@/components/toast-provider';
import Header from '@/components/header';
import Footer from '@/components/footer';
import ScrollToTop from '@/components/scroll-to-top';
import ViewTransitionRouter from '@/components/view-transition-router';
import { getAppUrl } from '@/lib/app-url';
import { Inter, Fraunces } from 'next/font/google';

// Phase 4 §4.1: next/font (self-hosted, preloaded, metric-adjusted fallbacks).
// Replaces the render-blocking Google Fonts <link> stylesheets whose
// font-swap reflow caused the FOOTER layout shift measured in the
// Phase 4 baseline (CLS 0,30-0,44). adjustFontFallback (default) generates
// a size-adjusted fallback face so pre-swap text occupies the same box.
// Manrope was declared but never used on key pages (font status always
// "unloaded") — removed. Only weights actually used are preloaded.
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-inter',
  preload: true,
  fallback: ['system-ui', 'arial'],
});

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
  variable: '--font-fraunces',
  preload: true,
  fallback: ['Georgia', 'serif'],
});

const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').origin;
  } catch {
    return null;
  }
})();

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: 'Atémi | Beauté, soins et accessoires',
    template: '%s | Atémi',
  },
  description: 'Atémi réunit des vendeurs indépendants et une sélection de beauté, soins capillaires, maquillage, parfums et accessoires. Les moyens de paiement et de livraison sont affichés selon votre pays et votre zone.',
  keywords: ['beauté', 'soins', 'perruques', 'extensions', 'maquillage', 'soins capillaires', 'soins du visage', 'parfums', 'accessoires beauté', 'commerce en ligne'],
  openGraph: {
    title: 'Atémi | Beauté, soins et accessoires',
    description: 'Découvrez une sélection de produits beauté et des vendeurs indépendants. Disponibilité selon le pays et la zone sélectionnés.',
    type: 'website',
    siteName: 'Atémi',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Atémi | Beauté, soins et accessoires',
    description: 'Découvrez une sélection de produits beauté et des vendeurs indépendants. Disponibilité selon le pays et la zone sélectionnés.',
  },
};

export const viewport: Viewport = {
  themeColor: '#FAF8F5',
  colorScheme: 'light',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${inter.variable} ${fraunces.variable}`}>
      <head>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        {/* Phase 4 §4.3: product media is served from Supabase — warm the
            connection so the LCP image discovery isn't blocked on TLS. */}
        {supabaseOrigin ? <link rel="preconnect" href={supabaseOrigin} /> : null}
      </head>
      <body className="font-atemiBody">
        <AuthProvider>
          <ToastProvider>
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-atemi-charcoal focus:text-atemi-ivory focus:rounded-lg"
            >
              Aller au contenu principal
            </a>
            <ViewTransitionRouter />
            <Header />
            {/* Phase 4 §4.1: min-h-svh reserves the first viewport so the
                footer is never painted inside it before streamed page
                content arrives (streaming-shell CLS measured in baseline). */}
            <div id="main-content" tabIndex={-1} className="min-h-svh">
              {children}
            </div>
            <Footer />
            <ScrollToTop />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
