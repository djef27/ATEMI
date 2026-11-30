import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import VendorProduitsPage from '@/app/vendor/produits/page';
import AdminVendeursPage from '@/app/admin/vendeurs/page';

jest.mock('@/lib/supabase/client', () => {
  const pending = new Promise<never>(() => undefined);
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'not', 'in', 'order', 'single']) {
    query[method] = () => query;
  }
  query.then = (resolve: (value: never) => unknown, reject: (error: unknown) => unknown) =>
    pending.then(resolve, reject);

  return { createClient: () => ({ from: () => query }) };
});

jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, profile: null, loading: false }),
}));

jest.mock('@/components/toast-provider', () => ({
  useToast: () => ({ showToast: jest.fn() }),
}));

jest.mock('@/components/PhoneInput', () => ({
  __esModule: true,
  default: () => <input aria-label="Téléphone" />,
  AFRICAN_COUNTRIES: [{ code: 'BJ', name: 'Bénin', dialCode: '+229' }],
}));

describe('UX-17 (complément) — spinners des pages de gestion annoncés', () => {
  it('annonce le chargement des produits vendeur dans une région live avec un libellé sr-only', () => {
    const { container } = render(<VendorProduitsPage />);

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent(/Chargement des produits/);
    expect(container.querySelector('.sr-only')).toHaveTextContent(/Chargement des produits/);
  });

  it('annonce le chargement des vendeurs admin dans une région live avec un libellé sr-only', () => {
    const { container } = render(<AdminVendeursPage />);

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent(/Chargement des vendeurs/);
    expect(container.querySelector('.sr-only')).toHaveTextContent(/Chargement des vendeurs/);
  });
});
