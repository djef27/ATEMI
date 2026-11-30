import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import MobileFilterBar from '@/components/mobile-filter-bar';

const push = jest.fn();
let query = '';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(query),
}));

const categories = [
  { id: '1', name: 'Mode', slug: 'mode' },
  { id: '2', name: 'Sacs', slug: 'sacs' },
];

describe('UX-11 — filtres mobiles', () => {
  beforeEach(() => {
    query = '';
    push.mockClear();
  });

  it('remplace les faux options par des selects natifs sans roles ARIA simulés', () => {
    render(<MobileFilterBar categories={categories} />);

    expect(document.querySelectorAll('[role="option"]')).toHaveLength(0);
    expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(0);

    const categorySelect = screen.getByRole('combobox', { name: 'Catégorie' });
    const sortSelect = screen.getByRole('combobox', { name: 'Trier par' });
    expect(categorySelect.tagName).toBe('SELECT');
    expect(sortSelect.tagName).toBe('SELECT');
    expect(categorySelect).toHaveValue('');
    expect(sortSelect).toHaveValue('new');
  });

  it('navigue via le changement natif des selects', () => {
    query = 'category=mode&sort=price_desc';
    render(<MobileFilterBar categories={categories} />);

    const categorySelect = screen.getByRole('combobox', { name: 'Catégorie' });
    const sortSelect = screen.getByRole('combobox', { name: 'Trier par' });
    expect(categorySelect).toHaveValue('mode');
    expect(sortSelect).toHaveValue('price_desc');

    fireEvent.change(categorySelect, { target: { value: 'sacs' } });
    expect(push).toHaveBeenCalledWith('/products?category=sacs&sort=price_desc');

    fireEvent.change(sortSelect, { target: { value: 'new' } });
    expect(push).toHaveBeenCalledWith('/products?category=mode');
  });
});
