const ATEMI_PUBLIC_PATHS = [
  '/a-propos',
  '/comment-ca-marche',
  '/contact',
  '/cgv',
  '/devenir-vendeur',
  '/design-system',
  '/politique-de-confidentialite',
  '/cart',
  '/checkout',
];

export function isAtemiPublicPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  return (
    path === '/' ||
    path === '/products' ||
    path.startsWith('/products/') ||
    ATEMI_PUBLIC_PATHS.some((route) => path === route || path.startsWith(`${route}/`))
  );
}
