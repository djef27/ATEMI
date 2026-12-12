/** @jest-environment node */
// Phase 2: SasPay reconciliation scenarios in mocks — divergent amount,
// cancellation/expiry, failed transaction, replay (already paid), success.

const mockGetPaymentStatus = jest.fn();
const mockGetCheckoutStatus = jest.fn();
const mockRpc = jest.fn(async () => ({ data: { already_processed: false, order_number: 'ATM-1' }, error: null }));
const mockDispatch = jest.fn(async () => undefined);

jest.mock('@/lib/payment/config', () => ({
  getPaymentConfig: jest.fn(() => ({ provider: 'saspay', sandbox: true })),
}));

jest.mock('@/lib/payment/providers/saspay', () => ({
  SasPayPaymentProvider: class MockSasPayProvider {
    getPaymentStatus(...args: unknown[]) { return mockGetPaymentStatus(...args); }
    getCheckoutStatus(...args: unknown[]) { return mockGetCheckoutStatus(...args); }
  },
}));

jest.mock('@/lib/payment/dispatch', () => ({
  dispatchPaymentActions: (...args: unknown[]) => mockDispatch(...args),
}));

import {
  reconcileSasPayCheckout,
  reconcileSasPayWebhook,
} from '@/lib/payment/saspay-reconciliation';

const sessionRow = {
  id: 'session-1',
  payment_id: 'payment-1',
  provider_session_id: 'checkout-1',
  provider_transaction_id: null as string | null,
  description: 'ATEMI-payment-1',
  status: 'pending',
};

function makeSupabase(opts: {
  paymentStatus?: string;
  paymentAmount?: number;
  sessionStatus?: string;
}) {
  const updates: Array<{ table: string; values: Record<string, unknown> }> = [];
  const payment = {
    id: 'payment-1',
    order_id: 'order-1',
    payment_type: 'full_payment',
    amount: opts.paymentAmount ?? 5000,
    currency: 'XOF',
    status: opts.paymentStatus ?? 'pending',
    provider_transaction_id: null,
  };
  const client = {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      builder.select = jest.fn(() => builder);
      builder.eq = jest.fn(() => builder);
      builder.in = jest.fn(() => builder);
      builder.order = jest.fn(() => builder);
      builder.limit = jest.fn(() => builder);
      builder.update = jest.fn((values: Record<string, unknown>) => {
        updates.push({ table, values });
        return builder;
      });
      builder.single = jest.fn(async () => {
        if (table === 'payments') return { data: payment, error: null };
        if (table === 'orders') {
          return {
            data: {
              id: 'order-1', order_number: 'ATM-1', status: 'pending_payment',
              deposit_amount: 5000, total_amount: 5000,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      });
      builder.maybeSingle = jest.fn(async () => {
        if (table === 'saspay_checkout_sessions') {
          return { data: { ...sessionRow, status: opts.sessionStatus ?? 'pending' }, error: null };
        }
        if (table === 'payments') return { data: { id: 'payment-1' }, error: null };
        return { data: null, error: null };
      });
      builder.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve({ data: null, error: null }).then(resolve, reject);
      return builder;
    },
    rpc: mockRpc,
  };
  return { client: client as never, updates };
}

function verification(overrides: Record<string, unknown> = {}) {
  return {
    status: 'approved',
    amount: 5000,
    currency: 'XOF',
    providerTransactionId: 'tx-1',
    metadata: { description: 'ATEMI-payment-1', reference: 'REF-1' },
    ...overrides,
  };
}

describe('SasPay reconciliation (mocks)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRpc.mockResolvedValue({ data: { already_processed: false, order_number: 'ATM-1' }, error: null });
    mockDispatch.mockResolvedValue(undefined);
  });

  it('rejects a divergent verified amount without calling the confirmation RPC', async () => {
    mockGetPaymentStatus.mockResolvedValue(verification({ amount: 4999 }));
    const { client } = makeSupabase({});
    await expect(reconcileSasPayWebhook(client, 'tx-1')).rejects.toThrow(/amount does not match/);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('maps a cancelled checkout to failed and persists the session status', async () => {
    mockGetCheckoutStatus.mockResolvedValue({ id: 'checkout-1', status: 'CANCELLED' });
    const { client, updates } = makeSupabase({});
    await expect(reconcileSasPayCheckout(client, 'payment-1')).resolves.toEqual({ status: 'failed' });
    expect(updates).toContainEqual({
      table: 'saspay_checkout_sessions',
      values: expect.objectContaining({ status: 'cancelled' }),
    });
  });

  it('maps an expired checkout to failed', async () => {
    mockGetCheckoutStatus.mockResolvedValue({ id: 'checkout-1', status: 'EXPIRED' });
    const { client, updates } = makeSupabase({});
    await expect(reconcileSasPayCheckout(client, 'payment-1')).resolves.toEqual({ status: 'failed' });
    expect(updates).toContainEqual({
      table: 'saspay_checkout_sessions',
      values: expect.objectContaining({ status: 'expired' }),
    });
  });

  it('persists a failed verified transaction as failed payment + session', async () => {
    mockGetPaymentStatus.mockResolvedValue(verification({ status: 'failed' }));
    const { client, updates } = makeSupabase({});
    await expect(reconcileSasPayWebhook(client, 'tx-1')).resolves.toEqual({ status: 'failed' });
    expect(updates).toContainEqual({
      table: 'payments',
      values: expect.objectContaining({ status: 'failed' }),
    });
    expect(updates).toContainEqual({
      table: 'saspay_checkout_sessions',
      values: expect.objectContaining({ status: 'failed' }),
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('treats a replayed success on an already-paid payment as already processed (no RPC)', async () => {
    mockGetPaymentStatus.mockResolvedValue(verification());
    const { client } = makeSupabase({ paymentStatus: 'paid' });
    await expect(reconcileSasPayWebhook(client, 'tx-1')).resolves.toEqual({
      status: 'paid',
      alreadyProcessed: true,
      orderNumber: 'ATM-1',
    });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('confirms a verified full payment through the RPC exactly once', async () => {
    mockGetPaymentStatus.mockResolvedValue(verification());
    const { client, updates } = makeSupabase({});
    await expect(reconcileSasPayWebhook(client, 'tx-1')).resolves.toEqual({
      status: 'paid',
      alreadyProcessed: false,
      orderNumber: 'ATM-1',
    });
    expect(mockRpc).toHaveBeenCalledWith('confirm_full_payment', expect.objectContaining({
      p_payment_id: 'payment-1',
      p_transaction_reference: 'REF-1',
    }));
    expect(updates).toContainEqual({
      table: 'saspay_checkout_sessions',
      values: expect.objectContaining({ status: 'paid' }),
    });
  });

  it('rejects a verified transaction whose id does not match the webhook transaction', async () => {
    mockGetPaymentStatus.mockResolvedValue(verification({ providerTransactionId: 'tx-other' }));
    const { client } = makeSupabase({});
    await expect(reconcileSasPayWebhook(client, 'tx-1')).rejects.toThrow(/different transaction/);
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
