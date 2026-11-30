import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import MediaUpload from '@/components/media-upload';

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ storage: { from: () => ({ upload: jest.fn(), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } }),
}));

describe('UX-26 — aperçus de media-upload', () => {
  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
  });

  it('utilise next/image en fill avec sizes pour les médias existants', () => {
    render(
      <MediaUpload
        productId="p1"
        existingMedia={[{ url: '/images/product-a.png', media_type: 'image', alt_text: 'Sac existant', sort_order: 0, is_primary: true }]}
        onMediaChange={jest.fn()}
      />
    );

    const image = screen.getByRole('img', { name: 'Sac existant' });
    expect(image).toHaveAttribute('data-nimg', 'fill');
    expect(image.getAttribute('sizes')).toBeTruthy();
  });

  it('utilise également next/image pour l’aperçu d’un fichier en attente', () => {
    const { container } = render(
      <MediaUpload productId="p1" existingMedia={[]} onMediaChange={jest.fn()} />
    );

    const input = container.querySelector('input[type="file"][accept*="image/jpeg"]') as HTMLInputElement;
    const file = new File(['dummy'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [file] } });

    const preview = screen.getByRole('img', { name: 'Aperçu' });
    expect(preview).toHaveAttribute('data-nimg', 'fill');
    // Les URL blob: ne peuvent pas passer par le loader Next.js ; elles sont
    // servies telles quelles, sans srcset (Next omet alors l'attribut sizes).
    expect(preview).not.toHaveAttribute('srcset');
  });
});
