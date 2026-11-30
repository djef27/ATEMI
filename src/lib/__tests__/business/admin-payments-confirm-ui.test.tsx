/** @jest-environment jsdom */

import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminPaiementsPage from '@/app/admin/paiements/page';
import { createClient } from '@/lib/supabase/client';

jest.mock('@/lib/supabase/client', () => ({ createClient: jest.fn() }));

const paymentId = '550e8400-e29b-41d4-a716-446655440003';

function setupPayments() {
  const query: any = {};
  query.select = jest.fn(() => query);
  query.eq = jest.fn(() => query);
  query.order = jest.fn(async () => ({
    data: [
      {
        id: paymentId,
        order_id: '550e8400-e29b-41d4-a716-446655440004',
        payment_type: 'full_payment',
        status: 'pending',
        amount: 10_000,
        transaction_reference: null,
        provider: 'kkiapay',
        payment_method: null,
        country: 'BJ',
        orders: {
          order_number: 'ATM-BIZ006',
          customer_name: 'Client Test',
          customer_phone: '+22900000000',
        },
      },
    ],
    error: null,
  }));

  (createClient as jest.Mock).mockReturnValue({
    from: jest.fn(() => query),
  });
}

describe('BIZ-006 — admin manual confirmation form', () => {
  let fetchMock: jest.Mock;
  let promptSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    setupPayments();
    fetchMock = jest.fn(async () => ({
      ok: true,
      json: async () => ({ success: true }),
    }));
    (global as any).fetch = fetchMock;
    promptSpy = jest.spyOn(window, 'prompt').mockReturnValue('Motif : virement reçu et vérifié');
  });

  afterEach(() => {
    promptSpy.mockRestore();
  });

  it('asks for a reason and posts admin_manual without a client reference', async () => {
    render(<AdminPaiementsPage />);

    await waitFor(() => expect(screen.getByRole('button', { name: /Confirmer/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Confirmer/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(promptSpy.mock.calls[0][0]).toMatch(/motif/i);

    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' });
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      payment_id: paymentId,
      payment_method: 'admin_manual',
      reason: 'Motif : virement reçu et vérifié',
    });
    expect(body).not.toHaveProperty('transaction_reference');
  });

  it('does not call the API when the operator cancels the reason prompt', async () => {
    promptSpy.mockReturnValue(null);
    render(<AdminPaiementsPage />);

    await waitFor(() => expect(screen.getByRole('button', { name: /Confirmer/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Confirmer/i }));

    await waitFor(() => expect(promptSpy).toHaveBeenCalledTimes(1));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
