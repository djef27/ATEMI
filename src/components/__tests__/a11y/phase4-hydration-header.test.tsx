import '@testing-library/jest-dom';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { TextDecoder, TextEncoder } from 'util';

// react-dom/server requires TextEncoder, absent from the jsdom globals here.
// Polyfill BEFORE requiring it (imports above are side-effect free).
(globalThis as { TextEncoder?: typeof TextEncoder }).TextEncoder = TextEncoder;
(globalThis as { TextDecoder?: typeof TextDecoder }).TextDecoder = TextDecoder;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import HeaderInner from '@/components/header-inner';

// Phase 4 §4.2: automated hydration guard. The header renders the persisted
// cart count; before the §4.2 fix it read the raw store at first render, so
// a returning visitor (persisted cart) diverged from the server HTML
// (React #418 on the Vercel Preview). This test hydrates server HTML with a
// non-empty persisted cart and fails on any hydration console error, then
// asserts the badge catches up after mount.

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: null, profile: null, loading: false, signOut: jest.fn(), refreshProfile: jest.fn() }),
}));

const persistedItems = [
  { product_id: 'p1', vendor_id: 'v1', name: 'Produit test', slug: 'produit-test', selling_price: 1000, quantity: 2, stock: 5, image_url: '' },
];

jest.mock('@/hooks/use-cart', () => ({
  // Simulates reality: the server render has no localStorage (empty cart),
  // the first client render sees the persisted cart. Without the mounted
  // gate in header-inner this diverges -> hydration mismatch error.
  useCart: (selector: (state: { items: typeof persistedItems; updateQuantity: () => void; removeItem: () => void }) => unknown) =>
    selector({
      items: (globalThis as { __mockServerPhase?: boolean }).__mockServerPhase ? [] : persistedItems,
      updateQuantity: jest.fn(),
      removeItem: jest.fn(),
    }),
}));

describe('Phase 4 §4.2 — hydratation du header avec panier persisté', () => {
  it('hydrate sans erreur console et affiche le compteur après montage', async () => {
    const element = <HeaderInner categories={[]} pathname="/" />;
    (globalThis as { __mockServerPhase?: boolean }).__mockServerPhase = true;
    const html = renderToString(element);
    (globalThis as { __mockServerPhase?: boolean }).__mockServerPhase = false;
    // Server render must show the empty-cart state (identical first client render).
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);

    const errors: string[] = [];
    const spy = jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.map(String).join(' '));
    });
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      await act(async () => {
        root = hydrateRoot(container, element, {
          onRecoverableError: (error) => {
            errors.push('recoverable: ' + String(error));
          },
        });
      });
    } finally {
      spy.mockRestore();
    }

    const hydrationErrors = errors.filter((e) => /hydrat|did not match|418/i.test(e));
    expect(hydrationErrors).toEqual([]);
    // After mount effects, the persisted count (2) is displayed.
    expect(container.querySelector('button[aria-label*="Panier (2"]')).not.toBeNull();
    await act(async () => {
      root?.unmount();
    });
    container.remove();
  });
});
