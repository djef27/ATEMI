'use client';

import Link from 'next/link';
import { useAuth } from '@/contexts/auth-context';
import { useCart } from '@/hooks/use-cart';
import { useState, useCallback, useEffect, useRef, startTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShoppingBag, User, Menu, X, LogOut, ChevronDown, Package, FileText, Search } from 'lucide-react';
import type { HomeCategory } from '@/lib/supabase/queries';
import CartDrawer from './cart-drawer';

interface HeaderInnerProps {
  categories: HomeCategory[];
  pathname?: string;
}

export default function HeaderInner({ categories, pathname = '/' }: HeaderInnerProps) {
  const { user, profile, loading, signOut } = useAuth();
  // Select the items themselves, not `getItemCount` — a selector returning a
  // stable function never changes identity, so the badge would never re-render.
  const cartItems = useCart((state) => state.items);
  const updateQuantity = useCart((state) => state.updateQuantity);
  const removeItem = useCart((state) => state.removeItem);
  // Phase 4 §4.2: the persisted cart rehydrates client-side only; rendering
  // its count before mount can diverge from the server HTML (React #418).
  // Display the server-identical empty state until mounted, then swap.
  const [cartMounted, setCartMounted] = useState(false);
  useEffect(() => {
    setCartMounted(true);
  }, []);
  const displayCartItems = cartMounted ? cartItems : [];
  const routePathname = usePathname() || pathname;
  const isCheckout = routePathname === '/checkout';
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const cartTriggerRef = useRef<HTMLButtonElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const shopRef = useRef<HTMLDivElement>(null);
  const shopTriggerRef = useRef<HTMLButtonElement>(null);
  const shopOpenedByClickRef = useRef(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const userTriggerRef = useRef<HTMLButtonElement>(null);
  const itemCount = displayCartItems.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = displayCartItems.reduce((sum, item) => sum + item.selling_price * item.quantity, 0);

  useEffect(() => {
    setCartOpen(false);
  }, [routePathname]);

  // Lock body scroll when mobile menu is open (html + body: iOS Safari
  // does not reliably honor overflow:hidden on body alone)
  useEffect(() => {
    if (!menuOpen) return;
    const originalOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;
    // Prevent scroll jump by preserving scroll position
    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (scrollBarWidth > 0) {
      document.body.style.paddingRight = `${scrollBarWidth}px`;
    }
    return () => {
      document.body.style.overflow = originalOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.body.style.paddingRight = originalPaddingRight;
    };
  }, [menuOpen]);

  // Close the mobile menu on Escape and when the viewport crosses to desktop.
  // While it is open it behaves as a modal dialog: focus starts inside and is
  // returned to the trigger on close.
  useEffect(() => {
    if (!menuOpen) return;
    const panel = menuPanelRef.current;
    const trigger = menuTriggerRef.current;
    panel?.querySelector<HTMLElement>('[data-menu-initial-focus]')?.focus() ?? panel?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const onViewportChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    desktopQuery.addEventListener('change', onViewportChange);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      desktopQuery.removeEventListener('change', onViewportChange);
      trigger?.focus();
    };
  }, [menuOpen]);

  // Keep keyboard navigation inside the open mobile panel.
  const trapMenuFocus = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const panel = menuPanelRef.current;
    if (!panel) return;
    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
    if (focusable.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!panel.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  // Desktop dropdowns: Escape returns focus to their trigger, clicks outside
  // dismiss them, and keyboard/opened-by-click interactions start inside.
  const closeDesktopMenus = useCallback(() => {
    setShopOpen(false);
    setUserMenuOpen(false);
  }, []);

  const handleDesktopEscape = useCallback(() => {
    if (shopOpen && shopOpenedByClickRef.current) shopTriggerRef.current?.focus();
    if (userMenuOpen) userTriggerRef.current?.focus();
    closeDesktopMenus();
  }, [shopOpen, userMenuOpen, closeDesktopMenus]);

  useEffect(() => {
    if (!shopOpen && !userMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDesktopEscape();
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (shopOpen && !shopRef.current?.contains(target)) setShopOpen(false);
      if (userMenuOpen && !userMenuRef.current?.contains(target)) setUserMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [shopOpen, userMenuOpen, handleDesktopEscape]);

  useEffect(() => {
    if (shopOpen && shopOpenedByClickRef.current) {
      shopRef.current?.querySelector<HTMLElement>('a[href]')?.focus();
    }
    if (userMenuOpen) {
      userMenuRef.current?.querySelector<HTMLElement>('a[href]')?.focus();
    }
  }, [shopOpen, userMenuOpen]);

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
      setSearchQuery('');
    }
  }, [searchQuery, router]);

  const handleSignOut = async () => {
    await signOut();
    setUserMenuOpen(false);
  };

  return (
    <>
      <header
        className="sticky top-0 z-50 border-b border-atemi-sand bg-atemi-ivory/95 backdrop-blur-sm"
        suppressHydrationWarning
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className={`flex items-center justify-between ${isCheckout ? 'h-14 sm:h-16' : 'h-16 sm:h-20'}`}>
            <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Atémi — accueil">
              <span className="font-atemiSerif text-2xl font-medium tracking-tight text-atemi-charcoal sm:text-3xl">
                Atémi
              </span>
              <span aria-hidden="true" className="mt-1 size-1.5 rounded-full bg-atemi-terracotta" />
            </Link>

            <nav className="mx-4 hidden flex-1 items-center justify-center gap-6 lg:flex xl:gap-8" aria-label="Navigation principale">
              <div
                ref={shopRef}
                className="relative"
                onMouseEnter={() => { shopOpenedByClickRef.current = false; setShopOpen(true); }}
                onMouseLeave={() => setShopOpen(false)}
              >
                <button
                  ref={shopTriggerRef}
                  type="button"
                  className="flex items-center gap-1.5 rounded-md text-sm font-medium text-atemi-muted transition-colors hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                  onClick={() => { shopOpenedByClickRef.current = true; setShopOpen(!shopOpen); }}
                  aria-expanded={shopOpen}
                  aria-haspopup="true"
                >
                  Boutique
                  <ChevronDown className={`size-3.5 transition-transform ${shopOpen ? 'rotate-180' : ''} motion-reduce:transition-none`} aria-hidden="true" />
                </button>

                {shopOpen && (
                  <div className="absolute left-1/2 top-full -translate-x-1/2 pt-3">
                    <div className="atemi-pop-in flex min-w-[340px] overflow-hidden rounded-atemi-lg border border-atemi-sand bg-white shadow-atemi-overlay">
                    <div className="min-w-[220px] py-3">
                      <Link
                        href="/products"
                        className="block px-5 py-2.5 text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-ivory"
                      >
                        Tous les produits
                      </Link>
                      {categories.map((cat) => {
                        const isActive = routePathname.includes(`category=${cat.slug}`);
                        return (
                          <Link
                            key={cat.id}
                            href={`/products?category=${cat.slug}`}
                            className={`block px-5 py-2.5 text-sm transition-colors hover:bg-atemi-ivory ${
                              isActive ? 'bg-atemi-sand/50 font-medium text-atemi-terracotta-text' : 'text-atemi-muted'
                            }`}
                          >
                            {cat.name}
                          </Link>
                        );
                      })}
                    </div>
                    {categories.find((cat) => cat.image_url) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={categories.find((cat) => cat.image_url)?.image_url || ''}
                        alt=""
                        aria-hidden="true"
                        className="hidden w-36 shrink-0 object-cover lg:block"
                        loading="lazy"
                      />
                    )}
                    </div>
                  </div>
                )}
              </div>

              <Link href="/products?sort=new" className="text-sm font-medium text-atemi-muted transition-colors hover:text-atemi-charcoal">
                Nouveautés
              </Link>
              <Link href="/products?sort=best" className="text-sm font-medium text-atemi-muted transition-colors hover:text-atemi-charcoal">
                Meilleures ventes
              </Link>
              <Link href="/comment-ca-marche" className="text-sm font-medium text-atemi-muted transition-colors hover:text-atemi-charcoal">
                Comment ça marche
              </Link>
            </nav>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <form onSubmit={handleSearch} className="hidden items-center lg:flex">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atemi-muted" aria-hidden="true" />
                  <label htmlFor="desktop-product-search" className="sr-only">Rechercher un produit</label>
                  <input
                    id="desktop-product-search"
                    name="q"
                    type="search"
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher…"
                    className="w-40 rounded-atemi-md border border-atemi-sand bg-white py-2 pl-9 pr-3 text-sm text-atemi-charcoal placeholder:text-atemi-muted transition-[width] focus-visible:w-56 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40 motion-reduce:transition-none lg:w-48 lg:focus-visible:w-64"
                  />
                </div>
              </form>

              <button
                type="button"
                onClick={() => setSearchOpen(!searchOpen)}
                className="rounded-atemi-md p-2.5 text-atemi-muted transition-colors hover:bg-atemi-sand/50 hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40 lg:hidden"
                aria-label="Rechercher"
              >
                <Search className="size-5" aria-hidden="true" />
              </button>

              <button
                ref={cartTriggerRef}
                type="button"
                onClick={() => startTransition(() => setCartOpen(true))}
                className="relative rounded-atemi-md p-2.5 text-atemi-charcoal transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                aria-label={`Panier (${itemCount} article${itemCount !== 1 ? 's' : ''})`}
                aria-haspopup="dialog"
                aria-expanded={cartOpen}
              >
                <ShoppingBag className="size-5" aria-hidden="true" />
                {itemCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-atemi-terracotta text-[10px] font-bold text-atemi-charcoal">
                    {itemCount > 9 ? '9+' : itemCount}
                  </span>
                )}
              </button>

              {loading ? (
                <div className="size-9 animate-pulse rounded-full bg-atemi-sand" />
              ) : user ? (
                <div ref={userMenuRef} className="relative">
                  <button
                    ref={userTriggerRef}
                    type="button"
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="flex items-center gap-1.5 rounded-atemi-md px-3 py-2 text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                    aria-expanded={userMenuOpen}
                    aria-haspopup="true"
                  >
                    <span className="flex size-7 items-center justify-center rounded-full bg-atemi-sand text-atemi-charcoal">
                      <User className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="hidden max-w-[100px] truncate sm:inline">
                      {profile?.full_name || user.email?.split('@')[0]}
                    </span>
                    <ChevronDown className="size-3" aria-hidden="true" />
                  </button>

                  {userMenuOpen && (
                    <>
                      <button
                        type="button"
                        className="fixed inset-0 z-40 cursor-default"
                        onClick={() => setUserMenuOpen(false)}
                        aria-label="Fermer le menu"
                        tabIndex={-1}
                      />
                      <div className="absolute right-0 z-50 mt-2 w-56 rounded-atemi-lg border border-atemi-sand bg-white py-2 shadow-atemi-overlay">
                        <div className="border-b border-atemi-sand px-4 py-3">
                          <p className="truncate text-sm font-medium text-atemi-charcoal">
                            {profile?.full_name}
                          </p>
                          <p className="truncate text-xs text-atemi-muted">{user.email}</p>
                        </div>

                        <Link
                          href="/mon-compte"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2.5 text-sm text-atemi-muted transition-colors hover:bg-atemi-ivory hover:text-atemi-charcoal"
                        >
                          <User className="size-4" aria-hidden="true" />
                          Mon compte
                        </Link>

                        <Link
                          href="/mes-commandes"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2.5 text-sm text-atemi-muted transition-colors hover:bg-atemi-ivory hover:text-atemi-charcoal"
                        >
                          <Package className="size-4" aria-hidden="true" />
                          Mes commandes
                        </Link>

                        <Link
                          href="/recu"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2.5 text-sm text-atemi-muted transition-colors hover:bg-atemi-ivory hover:text-atemi-charcoal"
                        >
                          <FileText className="size-4" aria-hidden="true" />
                          Mes reçus
                        </Link>

                        {profile?.role === 'vendor' && (
                          <Link
                            href="/vendor"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2 px-4 py-2.5 text-sm text-atemi-muted transition-colors hover:bg-atemi-ivory hover:text-atemi-charcoal"
                          >
                            Espace vendeur
                          </Link>
                        )}

                        {profile?.role === 'admin' && (
                          <Link
                            href="/admin"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2 px-4 py-2.5 text-sm text-atemi-muted transition-colors hover:bg-atemi-ivory hover:text-atemi-charcoal"
                          >
                            Administration
                          </Link>
                        )}

                        <div className="mt-1 border-t border-atemi-sand pt-1">
                          <button
                            type="button"
                            onClick={handleSignOut}
                            className="flex w-full items-center gap-2 rounded-atemi-md px-4 py-2.5 text-sm text-atemi-terracotta-text transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                          >
                            <LogOut className="size-4" aria-hidden="true" />
                            Déconnexion
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href="/login"
                    className="hidden px-4 py-2 text-sm font-medium text-atemi-muted transition-colors hover:text-atemi-charcoal sm:block"
                  >
                    Connexion
                  </Link>
                  <Link
                    href="/products"
                    className="rounded-atemi-pill bg-atemi-charcoal px-5 py-2.5 text-sm font-medium text-atemi-ivory transition-colors hover:bg-atemi-charcoal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                  >
                    Voir le catalogue
                  </Link>
                </div>
              )}

              <button
                ref={menuTriggerRef}
                type="button"
                onClick={() => startTransition(() => setMenuOpen(!menuOpen))}
                className="rounded-atemi-md p-3 text-atemi-charcoal transition-colors hover:bg-atemi-sand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40 lg:hidden touch-manipulation"
                aria-label="Menu"
                aria-expanded={menuOpen}
                aria-controls="mobile-menu-panel"
              >
                {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {searchOpen && (
            <div className="border-t border-atemi-sand bg-atemi-ivory py-4 lg:hidden">
              <form onSubmit={handleSearch} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atemi-muted" aria-hidden="true" />
                  <label htmlFor="mobile-product-search" className="sr-only">Rechercher un produit</label>
                  <input
                    id="mobile-product-search"
                    name="q"
                    type="search"
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher un produit…"
                    autoFocus
                    className="w-full rounded-atemi-md border border-atemi-sand bg-white py-3 pl-9 pr-4 text-sm text-atemi-charcoal placeholder:text-atemi-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => { setSearchOpen(false); setSearchQuery(''); }}
                  className="p-3 text-atemi-muted transition-colors hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40"
                  aria-label="Fermer la recherche"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </form>
            </div>
          )}
        </div>
      </header>

      <CartDrawer
        open={cartOpen}
        items={displayCartItems}
        itemCount={itemCount}
        subtotal={cartSubtotal}
        onClose={() => startTransition(() => setCartOpen(false))}
        onUpdateQuantity={(productId, quantity) => updateQuantity?.(productId, quantity)}
        onRemoveItem={(productId) => removeItem?.(productId)}
        returnFocusRef={cartTriggerRef}
      />

      {/* Rendered outside <header> on purpose: backdrop-filter creates a
          containing block for fixed descendants on mobile. */}
      {menuOpen && (
        <>
          <div
            data-testid="mobile-menu-backdrop"
            className="atemi-backdrop-in fixed inset-0 z-40 bg-atemi-charcoal/30 lg:hidden"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={menuPanelRef}
            id="mobile-menu-panel"
            data-testid="mobile-menu-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-menu-title"
            tabIndex={-1}
            onKeyDown={trapMenuFocus}
            className="atemi-menu-in fixed inset-y-0 right-0 z-[60] flex w-full max-w-sm flex-col border-l border-atemi-sand bg-atemi-ivory lg:hidden"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-atemi-sand bg-atemi-ivory px-4 py-3">
              <h2 id="mobile-menu-title" className="text-sm font-semibold text-atemi-charcoal">Menu</h2>
              <button
                type="button"
                data-menu-initial-focus
                onClick={() => setMenuOpen(false)}
                className="rounded-atemi-md p-2 text-atemi-muted transition-colors hover:bg-atemi-sand hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40 touch-manipulation"
                aria-label="Fermer le menu"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <nav
              data-testid="mobile-menu-nav"
              className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain py-4 pb-safe"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <Link
                href="/"
                onClick={() => setMenuOpen(false)}
                className="mx-3 block rounded-atemi-md px-4 py-3 text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-sand/50"
              >
                Accueil
              </Link>

              <div className="px-4 py-2">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-atemi-terracotta-text">Boutique</p>
                <Link
                  href="/products"
                  onClick={() => setMenuOpen(false)}
                  className="block py-2 text-sm text-atemi-muted transition-colors hover:text-atemi-charcoal"
                >
                  Tous les produits
                </Link>
                {categories.map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/products?category=${cat.slug}`}
                    onClick={() => setMenuOpen(false)}
                    className="block py-2 text-sm text-atemi-muted transition-colors hover:text-atemi-charcoal"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>

              <Link
                href="/products?sort=new"
                onClick={() => setMenuOpen(false)}
                className="mx-3 block rounded-atemi-md px-4 py-3 text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-sand/50"
              >
                Nouveautés
              </Link>
              <Link
                href="/products?sort=best"
                onClick={() => setMenuOpen(false)}
                className="mx-3 block rounded-atemi-md px-4 py-3 text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-sand/50"
              >
                Meilleures ventes
              </Link>
              <Link
                href="/comment-ca-marche"
                onClick={() => setMenuOpen(false)}
                className="mx-3 block rounded-atemi-md px-4 py-3 text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-sand/50"
              >
                Comment ça marche
              </Link>

              <div className="mt-2 space-y-2 border-t border-atemi-sand px-4 pt-2">
                {!user && (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setMenuOpen(false)}
                      className="mx-3 block w-full rounded-atemi-md border border-atemi-sand px-4 py-3 text-center text-sm font-medium text-atemi-charcoal transition-colors hover:bg-atemi-sand/50"
                    >
                      Connexion
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMenuOpen(false)}
                      className="mx-3 block w-full rounded-atemi-md bg-atemi-charcoal px-4 py-3 text-center text-sm font-medium text-atemi-ivory transition-colors hover:bg-atemi-charcoal/90"
                    >
                      Inscription
                    </Link>
                  </>
                )}
              </div>
            </nav>

            <div className="h-4 pb-safe" aria-hidden="true" />
          </div>
        </>
      )}
    </>
  );
}
