import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import GlobalError from '@/app/error';
import NotFound from '@/app/not-found';
import ProductsError from '@/app/products/error';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

describe('UX-15 — titre principal des pages d’erreur', () => {
  it('utilise un h1 unique pour la page globale', () => {
    render(<GlobalError error={new Error('boom')} reset={jest.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Une erreur est survenue' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });

  it('utilise un h1 unique pour la page 404', () => {
    render(<NotFound />);
    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });

  it('utilise un h1 unique pour la page d’erreur du catalogue', () => {
    render(<ProductsError error={new Error('boom')} reset={jest.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Erreur lors du chargement' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });
});
