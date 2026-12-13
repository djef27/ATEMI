import '@testing-library/jest-dom';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { TextDecoder, TextEncoder } from 'util';

// See phase4-hydration-header.test.tsx for the polyfill rationale.
(globalThis as { TextEncoder?: typeof TextEncoder }).TextEncoder = TextEncoder;
(globalThis as { TextDecoder?: typeof TextDecoder }).TextDecoder = TextDecoder;
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import FooterInner from '@/components/footer-inner';

// Phase 4 §4.2: the footer theme is pathname-dependent. On the Vercel
// Preview, server HTML for '/' carried the fallback theme while the client
// computed the public theme -> React #418 on every WebKit home load
// (reproduced 5/5, HTML diff: bg-[#1A1919] vs bg-atemi-charcoal).
// The fix renders the fallback theme until mount on BOTH sides; this test
// hydrates with pathname '/' from both phases and fails on any mismatch.

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: null, profile: null, loading: false, signOut: jest.fn(), refreshProfile: jest.fn() }),
}));

const contact = {
  email: '',
  phoneDisplay: '+229 00 00 00 00',
  whatsappUrl: 'https://wa.me/229000000000',
  city: 'Ville',
  country: 'Pays',
  addressLine: '',
  contactAddress: '',
  contactEmail: '',
  contactPhone: '',
  contactCity: '',
  contactCountry: '',
};
const social = { instagram: '', facebook: '', tiktok: '' };

describe('Phase 4 §4.2 — hydratation du footer (thème selon pathname)', () => {
  it('hydrate sans erreur et applique le thème public après montage', async () => {
    const element = <FooterInner categories={[]} contact={contact as never} social={social as never} />;
    const html = renderToString(element);
    // Server HTML must be the neutral fallback theme (identical first client render).
    expect(html).toContain('bg-[#1A1919]');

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

    expect(errors.filter((e) => /hydrat|did not match|418/i.test(e))).toEqual([]);
    // After mount, '/' is a public path -> Atelier dark theme applies.
    expect(container.querySelector('footer')?.className).toContain('bg-atemi-charcoal');
    await act(async () => {
      root?.unmount();
    });
    container.remove();
  });
});
