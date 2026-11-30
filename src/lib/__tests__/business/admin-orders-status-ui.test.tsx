/** @jest-environment jsdom */

import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import AdminCommandesPage from '@/app/admin/commandes/page';
import { createClient } from '@/lib/supabase/client';

jest.mock('@/lib/supabase/client', () => ({ createClient: jest.fn() }));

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

const order = (id: string, status: string) => ({
  id,
  order_number: `ATM-${id}`,
  customer_name: 'Client Test',
  customer_phone: '+22900000000',
  total_amount: 10_000,
  deposit_amount: 5_000,
  payment_model: 'deposit',
  status,
  created_at: '2026-01-01T00:00:00.000Z',
});

describe('BIZ-017 — admin order status selector', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const orders = [order('1', 'confirmed'), order('2', 'completed'), order('3', 'cancelled')];
    (createClient as jest.Mock).mockReturnValue({
      from: jest.fn(() => ({
        select: jest.fn(() => ({
          order: jest.fn(() => ({
            limit: jest.fn(async () => ({ data: orders, error: null })),
          })),
        })),
      })),
    });
  });

  it('only renders the selector for statuses canAdminUpdateStatus allows', async () => {
    render(<AdminCommandesPage />);

    await waitFor(() => expect(screen.getByText('ATM-1')).toBeInTheDocument());

    const selectors = screen.getAllByRole('combobox', { name: 'Statut de la commande' });
    expect(selectors).toHaveLength(1);
    expect(selectors[0]).toHaveValue('confirmed');

    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText('cancelled')).toBeInTheDocument();
  });
});
