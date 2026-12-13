import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/contexts/auth-context';
import { ToastProvider } from '@/components/toast-provider';
import Header from '@/components/header';
import Footer from '@/components/footer';
import ScrollToTop from '@/components/scroll-to-top';
import ViewTransitionRouter from '@/components/view-transition-router';
import { getAppUrl } from '@/lib/app-url';

// Phase 4 §4.1: fonts are self-hosted variable WOFF2 (@font-face in
// globals.css, preload below). next/font/google was tried first but its
// loader crashes the Vercel build ("Cannot read properties of null" while
// parsing the Google Fonts CSS response) — manual @font-face with the same
// metric-adjusted fallbacks keeps the CLS fix without a build-time fetch.
// Manrope was dropped: declared but never used on key pages.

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
    <html lang="fr">
      <head>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/fraunces-var.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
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
