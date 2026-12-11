import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/contexts/auth-context';
import { ToastProvider } from '@/components/toast-provider';
import Header from '@/components/header';
import Footer from '@/components/footer';
import ScrollToTop from '@/components/scroll-to-top';
import { getAppUrl } from '@/lib/app-url';

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: 'Atémi | Marketplace africaine de mode, beauté et accessoires',
    template: '%s | Atémi',
  },
  description: 'Atémi met en lumière les vendeurs et les créations d’Afrique. Notre premier marché est le Bénin ; les paiements et livraisons disponibles sont indiqués selon votre pays et votre zone.',
  keywords: ['marketplace africaine', 'mode africaine', 'créateurs africains', 'chaussures', 'beauté', 'perruques', 'accessoires', 'commerce en ligne', 'Bénin'],
  openGraph: {
    title: 'Atémi | La marketplace des talents africains',
    description: 'Découvrez les créations et les vendeurs d’Afrique. Disponibilité selon les marchés actuellement ouverts.',
    type: 'website',
    siteName: 'Atémi',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Atémi | La marketplace des talents africains',
    description: 'Découvrez les créations et les vendeurs d’Afrique. Disponibilité selon les marchés actuellement ouverts.',
  },
};

export const viewport: Viewport = {
  themeColor: '#F8F4ED',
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
        {/*
          Load the fonts in the browser instead of through `next/font/google`:
          that loader downloads fonts at compile time and can hang the whole
          dev server / production build when Google Fonts is unreachable.
          The CSS variables are defined in globals.css so the Tailwind font
          stacks keep working, with system fallbacks when offline.
        */}
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* This is the root App Router layout, so the stylesheet applies to every page. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@500;600;700&display=swap"
        />
        {/* Serif éditoriale ouverte (Fraunces, SIL OFL) pour les titres des
            pages clés. Requête séparée : l’API Google Fonts exige les familles
            dans l’ordre alphabétique dans une même URL. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500..700&display=swap"
        />
        {/* Display cosmetique premium (OFL). Requete separee pour garder les autres polices stables. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&display=swap"
        />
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
            <Header />
            <div id="main-content" tabIndex={-1}>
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
