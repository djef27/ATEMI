import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ProductGallery from '@/components/product-gallery';

const images = [
  { image_url: '/images/product-a.png', alt_text: 'Vue A' },
  { image_url: '/images/product-b.png', alt_text: 'Vue B' },
];

describe('UX-22 — indicateurs de la galerie', () => {
  it('ne déclare pas de tablist incomplet et garde la lightbox responsive', () => {
    render(<ProductGallery images={images} videos={[]} productName="Sac test" />);
    fireEvent.click(screen.getByRole('button', { name: /Agrandir l'image 1 de Sac test/ }));

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    const indicators = document.querySelector('[aria-label="Choisir un média"]');
    expect(indicators).not.toBeNull();
    expect(indicators).not.toHaveAttribute('role', 'tablist');

    const dialog = screen.getByRole('dialog', { name: 'Galerie de Sac test' });
    expect(dialog.className).toMatch(/(?:^|\s)lg:/);
    expect(within(dialog).getByRole('img', { name: 'Vue A' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Média 2' }));
    expect(within(dialog).getByRole('img', { name: 'Vue B' })).toBeInTheDocument();
  });
});
