import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SuiviPage from '@/app/suivi/page';

const mockRpc = jest.fn();

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

function fillTokenForm() {
  fireEvent.change(screen.getByLabelText('Numéro de commande'), {
    target: { value: 'ATM-TEST-1' },
  });
  fireEvent.change(screen.getByLabelText('Token de suivi (UUID)'), {
    target: { value: 'token-test' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Chercher' }));
}

describe('UX-21 (complément) — annonces de la page de suivi', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('annonce une commande introuvable dans une alerte dédiée', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('introuvable') });

    render(<SuiviPage />);
    fillTokenForm();

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/Commande non trouvée/)
    );
  });

  it('annonce la commande trouvée dans une région live', async () => {
    mockRpc.mockResolvedValue({
      data: {
        success: true,
        order: {
          order_number: 'ATM-TEST-1',
          status: 'confirmed',
          total_amount: 12000,
          deposit_amount: 12000,
          delivery_balance: 0,
          delivery_city: 'Cotonou',
          delivery_address: 'Centre-ville',
          delivery_required: true,
          created_at: '2026-01-01T10:00:00Z',
          items: [],
        },
      },
      error: null,
    });

    render(<SuiviPage />);
    fillTokenForm();

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Commande ATM-TEST-1 trouvée')
    );
  });
});
