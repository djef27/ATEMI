/** @jest-environment jsdom */

import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import VendorCommandesPage from '@/app/vendor/commandes/page';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/contexts/auth-context';

jest.mock('@/lib/supabase/client', () => ({ createClient: jest.fn() }));

jest.mock('@/contexts/auth-context', () => ({
  useAuth: jest.fn(() => ({ user: { id: 'user-1' } })),
}));

jest.mock('@/components/order-status-select', () => ({
  __esModule: true,
  default: ({ value }: { value: string }) => {
    const React = require('react');
    return React.createElement(
      'select',
      { 'aria-label': 'Statut de la commande', value, onChange: () => undefined },
      React.createElement('option', { value }, value)
    );
  },
}));

describe('BIZ-014 — vendor order payment labels', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-1' } });

    const itemRows = [
      {
        order_id: 'order-full',
        quantity: 1,
        line_total: 10_000,
        deposit_amount_snapshot: 10_000,
        remaining_amount_snapshot: 0,
      },
      {
        order_id: 'order-legacy',
        quantity: 1,
        line_total: 8_000,
        deposit_amount_snapshot: 4_000,
        remaining_amount_snapshot: 4_000,
      },
    ];

    const orders = [
      {
        id: 'order-full',
        order_number: 'ATM-FULL',
        status: 'confirmed',
        customer_name: 'Client Full',
        created_at: '2026-01-01T00:00:00.000Z',
        payment_model: 'full_payment',
      },
      {
        id: 'order-legacy',
        order_number: 'ATM-LEGACY',
        status: 'confirmed',
        customer_name: 'Client Legacy',
        created_at: '2026-01-02T00:00:00.000Z',
        payment_model: null,
      },
    ];

    (createClient as jest.Mock).mockReturnValue({
      from: jest.fn((table: string) => {
        if (table === 'order_items') {
          return {
            select: jest.fn(() => ({
              eq: jest.fn(async () => ({ data: itemRows, error: null })),
            })),
          };
        }
        if (table === 'vendors') {
          return {
            select: jest.fn(() => ({
              eq: jest.fn(() => ({
                single: jest.fn(async () => ({ data: { id: 'vendor-1' }, error: null })),
              })),
            })),
          };
        }
        if (table === 'orders') {
          return {
            select: jest.fn(() => ({
              in: jest.fn(() => ({
                order: jest.fn(async () => ({ data: orders, error: null })),
              })),
            })),
          };
        }
        throw new Error(`Table inattendue: ${table}`);
      }),
    });
  });

  it('shows Payé intégralement for full_payment and keeps Acompte/Solde for legacy orders', async () => {
    render(<VendorCommandesPage />);

    await waitFor(() => expect(screen.getByText('ATM-FULL')).toBeInTheDocument());

    const fullCard = screen.getByText('ATM-FULL').closest('div.rounded-2xl') as HTMLElement;
    expect(within(fullCard).getByText(/Payé intégralement/i)).toBeInTheDocument();
    expect(within(fullCard).queryByText(/Acompte:/i)).not.toBeInTheDocument();
    expect(within(fullCard).queryByText(/Solde:/i)).not.toBeInTheDocument();

    // Historical orders without a usable payment_model keep their labels.
    const legacyCard = screen.getByText('ATM-LEGACY').closest('div.rounded-2xl') as HTMLElement;
    expect(within(legacyCard).getByText(/Acompte:/i)).toBeInTheDocument();
    expect(within(legacyCard).getByText(/Solde:/i)).toBeInTheDocument();
    expect(within(legacyCard).queryByText(/Payé intégralement/i)).not.toBeInTheDocument();
  });
});
