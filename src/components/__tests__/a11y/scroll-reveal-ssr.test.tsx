import '@testing-library/jest-dom';
import { act, render, waitFor } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'node:util';
import { ScrollReveal } from '@/components/home/ScrollReveal';

(globalThis as { TextEncoder?: typeof TextEncoder }).TextEncoder ??= TextEncoder;
(globalThis as { TextDecoder?: typeof TextDecoder }).TextDecoder ??= TextDecoder;
const { renderToStaticMarkup } = require('react-dom/server') as typeof import('react-dom/server');

let mockCallback: IntersectionObserverCallback;
const mockObserve = jest.fn();
const mockDisconnect = jest.fn();
const mockUnobserve = jest.fn();

function setReducedMotion(matches: boolean) {
  window.matchMedia = jest.fn().mockReturnValue({ matches } as MediaQueryList);
}

function setIntersectionObserver(available: boolean) {
  if (!available) {
    (globalThis as { IntersectionObserver?: typeof IntersectionObserver }).IntersectionObserver = undefined;
    return;
  }
  globalThis.IntersectionObserver = jest.fn((callback: IntersectionObserverCallback) => {
    mockCallback = callback;
    return {
      observe: mockObserve,
      unobserve: mockUnobserve,
      disconnect: mockDisconnect,
    } as unknown as IntersectionObserver;
  }) as unknown as typeof IntersectionObserver;
}

function triggerIntersection(isIntersecting: boolean) {
  act(() => {
    mockCallback(
      [{ isIntersecting } as IntersectionObserverEntry],
      { unobserve: mockUnobserve } as unknown as IntersectionObserver
    );
  });
}

describe('UX-28 — rendu initial visible du ScrollReveal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setReducedMotion(false);
    setIntersectionObserver(true);
  });

  it('sert un contenu visible côté serveur', () => {
    const html = renderToStaticMarkup(<ScrollReveal>Contenu</ScrollReveal>);
    expect(html).toContain('opacity-100 translate-y-0');
    expect(html).not.toContain('opacity-0');
  });

  it('n’anime qu’après montage puis révèle à l’intersection', async () => {
    const { container } = render(<ScrollReveal>Contenu</ScrollReveal>);
    await waitFor(() => expect(container.firstChild).toHaveClass('opacity-0', 'translate-y-8'));

    triggerIntersection(true);

    await waitFor(() => expect(container.firstChild).toHaveClass('opacity-100', 'translate-y-0'));
    expect(mockUnobserve).toHaveBeenCalled();
  });

  it('reste visible avec prefers-reduced-motion', async () => {
    setReducedMotion(true);
    const { container } = render(<ScrollReveal>Contenu</ScrollReveal>);
    await waitFor(() => expect(container.firstChild).toHaveClass('opacity-100', 'translate-y-0'));
    expect(globalThis.IntersectionObserver).not.toHaveBeenCalled();
  });

  it('reste visible sans IntersectionObserver', async () => {
    setIntersectionObserver(false);
    const { container } = render(<ScrollReveal>Contenu</ScrollReveal>);
    await waitFor(() => expect(container.firstChild).toHaveClass('opacity-100', 'translate-y-0'));
  });
});
