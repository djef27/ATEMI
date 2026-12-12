'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => {
    finished?: Promise<unknown>;
    ready?: Promise<unknown>;
    updateCallbackDone?: Promise<unknown>;
  };
};

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Progressive View Transitions for internal navigations.
 *
 * Next.js 15.5's experimental.viewTransition expects React 19 (this app pins
 * React 18.3), so we feature-detect document.startViewTransition instead and
 * fall back to plain Next navigation everywhere else (WebKit older builds,
 * reduced-motion users, modified clicks, downloads, external links).
 * Links keep their normal href/focus semantics; we only wrap the router push.
 */
export default function ViewTransitionRouter() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const doc = document as ViewTransitionDocument;
    if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) return;

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute('data-no-view-transition')) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Hash-only changes and same-page anchors keep native behaviour.
      if (url.pathname + url.search === window.location.pathname + window.location.search) return;

      event.preventDefault();
      const destination = url.pathname + url.search + url.hash;
      const transition = doc.startViewTransition?.(() => {
        router.push(destination);
        // Give React a tick to commit the new tree inside the transition.
        return new Promise<void>((resolve) => window.setTimeout(resolve, 60));
      });
      transition?.finished?.catch(() => {
        /* Skipped/interrupted transitions must never block navigation. */
      });
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router, pathname]);

  return null;
}
