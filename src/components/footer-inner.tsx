'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Facebook, Instagram, MessageCircle, ShoppingBag } from 'lucide-react';
import { isAtemiPublicPath } from '@/lib/atemi-public-routes';
import { useAuth } from '@/contexts/auth-context';
import type { SiteContactConfig, SiteSocialLinks } from '@/lib/site-config';

interface FooterInnerProps {
  categories: Array<{ id: string; name: string; slug: string }>;
  contact: SiteContactConfig;
  social: SiteSocialLinks;
}

export default function FooterInner({ categories, contact, social }: FooterInnerProps) {
  const { user } = useAuth();
  const pathname = usePathname() || '/';
  // Phase 4 §4.2: on the Vercel Preview the server-rendered footer theme
  // diverged from the client's (pathname at build-time prerender of '/'
  // resolved to the fallback branch, client to the public branch) causing
  // React #418 on every WebKit load of the home page. Render the neutral
  // fallback theme until mounted — identical on server and first client
  // render everywhere — then apply the pathname theme after mount.
  const [themeHydrated, setThemeHydrated] = useState(false);
  useEffect(() => {
    setThemeHydrated(true);
  }, []);
  const isAtemiPublic = themeHydrated ? isAtemiPublicPath(pathname) : false;
  const isCommerceShell = themeHydrated ? pathname === '/cart' || pathname === '/checkout' : false;
  const displayFont = 'font-atemiDisplay';
  const footerTheme = isCommerceShell
    ? {
        background: 'bg-atemi-ivory',
        foreground: 'text-atemi-charcoal',
        muted: 'text-atemi-muted',
        subtle: 'text-atemi-muted/80',
        accent: 'text-atemi-terracotta-text',
        border: 'border-atemi-sand',
        hover: 'hover:text-atemi-terracotta-text',
      }
    : isAtemiPublic
    ? {
        background: 'bg-atemi-charcoal',
        foreground: 'text-atemi-ivory',
        muted: 'text-atemi-ivory/70',
        subtle: 'text-atemi-ivory/55',
        accent: 'text-atemi-sand',
        border: 'border-atemi-ivory/15',
        hover: 'hover:text-atemi-terracotta',
      }
    : {
        background: 'bg-[#1A1919]',
        foreground: 'text-white',
        muted: 'text-gray-300',
        subtle: 'text-gray-500',
        accent: 'text-primary-300',
        border: 'border-gray-800/50',
        hover: 'hover:text-primary-400',
      };

  const linkClass = `text-sm ${footerTheme.muted} transition-colors ${footerTheme.hover}`;

  return (
    <footer className={`relative overflow-hidden ${footerTheme.background} ${footerTheme.foreground}`}>
      <div className={`h-px bg-gradient-to-r from-transparent ${isAtemiPublic ? 'via-atemi-terracotta/70' : 'via-primary-600/40'} to-transparent`} />
      {isAtemiPublic && (
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full border border-atemi-ivory/10" />
      )}

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-10 md:grid-cols-4">
          <div>
            <Link href="/" className="mb-4 inline-flex items-center gap-2">
              <ShoppingBag className={`size-6 ${footerTheme.accent}`} aria-hidden="true" />
              <span className={`${displayFont} text-xl font-bold`}>Atémi</span>
            </Link>
            <p className={`mb-6 max-w-xs text-sm leading-relaxed ${footerTheme.muted}`}>
              Une sélection beauté et des créations proposées par des vendeurs indépendants.
            </p>
            <div className="flex gap-4">
              {social.instagram && (
                <a href={social.instagram} target="_blank" rel="noopener noreferrer" className={`${footerTheme.muted} ${footerTheme.hover}`} aria-label="Instagram">
                  <Instagram className="size-5" aria-hidden="true" />
                </a>
              )}
              {social.facebook && (
                <a href={social.facebook} target="_blank" rel="noopener noreferrer" className={`${footerTheme.muted} ${footerTheme.hover}`} aria-label="Facebook">
                  <Facebook className="size-5" aria-hidden="true" />
                </a>
              )}
              <a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer" className={`${footerTheme.muted} ${footerTheme.hover}`} aria-label="WhatsApp">
                <MessageCircle className="size-5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div>
            <h2 className={`mb-4 ${displayFont} font-semibold ${footerTheme.accent}`}>Boutique</h2>
            <ul className="space-y-3">
              <li><Link href="/products" className={linkClass}>Tous les produits</Link></li>
              {categories.map((category) => (
                <li key={category.id}>
                  <Link href={`/products?category=${category.slug}`} className={linkClass}>
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className={`mb-4 ${displayFont} font-semibold ${footerTheme.accent}`}>Aide</h2>
            <ul className="space-y-3">
              <li><Link href="/comment-ca-marche" className={linkClass}>Comment ça marche</Link></li>
              {user ? (
                <>
                  <li><Link href="/mes-commandes" className={linkClass}>Mes commandes</Link></li>
                  <li><Link href="/mon-compte" className={linkClass}>Mon compte</Link></li>
                </>
              ) : (
                <li><Link href="/login" className={linkClass}>Connexion</Link></li>
              )}
            </ul>
          </div>

          <div>
            <h2 className={`mb-4 ${displayFont} font-semibold ${footerTheme.accent}`}>Contact</h2>
            <ul className="space-y-3">
              <li className={`text-sm ${footerTheme.muted}`}>{contact.city}, {contact.country}</li>
              <li><a href={`tel:${contact.phoneDisplay.replace(/\s/g, '')}`} className={linkClass}>{contact.phoneDisplay}</a></li>
              {contact.email && (
                <li><a href={`mailto:${contact.email}`} className={linkClass}>{contact.email}</a></li>
              )}
            </ul>
          </div>
        </div>

        <div className={`mt-8 flex flex-col items-center justify-between gap-4 border-t pt-6 sm:mt-12 sm:flex-row sm:pt-8 ${footerTheme.border}`}>
          <p className={`text-sm ${footerTheme.subtle}`}>
            &copy; {new Date().getFullYear()} Atémi. Tous droits réservés.
          </p>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            <Link href="/cgv" className={`text-sm ${footerTheme.subtle} ${footerTheme.hover}`}>Conditions générales</Link>
            <Link href="/politique-de-confidentialite" className={`text-sm ${footerTheme.subtle} ${footerTheme.hover}`}>Politique de confidentialité</Link>
            {contact.email && (
              <a href={`mailto:${contact.email}`} className={`text-sm ${footerTheme.subtle} ${footerTheme.hover}`}>Contact</a>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
