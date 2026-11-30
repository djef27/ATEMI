import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import ProductsPage from '@/app/products/page';

type QueryResult = { data: unknown; error: unknown };

const mockFrom = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: jest.fn(async () => ({ from: (table: string) => mockFrom(table) })),
}));

jest.mock('@/components/catalog-hero', () => function MockCatalogHero() {
  return <div data-testid="hero" />;
});
jest.mock('@/components/search-bar', () => function MockSearchBar() {
  return <div data-testid="search" />;
});
jest.mock('@/components/sort-select', () => function MockSortSelect() {
  return <div data-testid="sort" />;
});
jest.mock('@/components/mobile-filter-bar', () => function MockMobileFilterBar() {
  return <div data-testid="filters" />;
});
jest.mock('@/components/breadcrumbs', () => function MockBreadcrumbs() {
  return <nav data-testid="breadcrumbs" />;
});
jest.mock('@/components/product-card', () => function MockProductCard() {
  return <div data-testid="product" />;
});

function queryFor(result: QueryResult) {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'ilike', 'order', 'range', 'in', 'single']) {
    query[method] = jest.fn(() => query);
  }
  query.then = (resolve: (value: QueryResult) => unknown, reject: (error: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return query;
}

async function renderCatalog(productsResult: QueryResult) {
  mockFrom.mockImplementation((table: string) =>
    queryFor(table === 'products' ? productsResult : { data: [], error: null })
  );

  const page = await ProductsPage({ searchParams: Promise.resolve({}) });
  render(page);
}

describe('UX-18 (complément) — états du catalogue annoncés', () => {
  beforeEach(() => {
    mockFrom.mockReset();
  });

  it('annonce le chargement impossible et propose un bouton Réessayer', async () => {
    await renderCatalog({ data: null, error: new Error('chargement impossible') });

    expect(screen.getByRole('alert')).toHaveTextContent(/Impossible de charger les produits/);
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });

  it('annonce l’état vide dans une région live quand aucun produit n’est disponible', async () => {
    await renderCatalog({ data: [], error: null });

    expect(screen.getByRole('status')).toHaveTextContent(/Aucun produit disponible/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
