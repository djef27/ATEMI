import { fireEvent, render, screen, within } from '@testing-library/react';
import ProductGallery from '@/components/product-gallery';

describe('UX-01 — product gallery lightbox', () => {
  const images = [
    { image_url: '/images/product-a.png', alt_text: 'Vue A' },
    { image_url: '/images/product-b.png', alt_text: null },
  ];

  it('renders a responsive dialog that is not hidden on desktop breakpoints', () => {
    render(<ProductGallery images={images} videos={[]} productName="Sac test" />);

    fireEvent.click(screen.getByRole('button', { name: /Agrandir l'image 1 de Sac test/ }));

    const dialog = screen.getByRole('dialog', { name: 'Galerie de Sac test' });

    // jsdom does not evaluate Tailwind, so the responsive utility classes on
    // the rendered element are what determine whether the dialog is usable on
    // large screens.
    expect(dialog.className).not.toMatch(/(?:^|\s)lg:hidden(?:\s|$)/);
    expect(dialog.className).toMatch(/(?:^|\s)lg:/);

    // The dialog must stack above the click-to-close backdrop, otherwise the
    // backdrop still covers the media and swallows interaction.
    const backdrop = document.querySelector('div[aria-hidden="true"].fixed');
    const zIndex = (element: Element | null) => {
      const classes = element?.className ?? '';
      const arbitrary = classes.match(/z-\[(\d+)\]/)?.[1];
      const named = classes.match(/(?:^|\s)z-(\d+)(?:\s|$)/)?.[1];
      return Number(arbitrary ?? named ?? 0);
    };
    expect(zIndex(dialog)).toBeGreaterThan(zIndex(backdrop));

    expect(within(dialog).getByRole('button', { name: 'Fermer' })).toBeTruthy();
    expect(within(dialog).getByRole('img', { name: 'Vue A' })).toBeTruthy();
  });
});
