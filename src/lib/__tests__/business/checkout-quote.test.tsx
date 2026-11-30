import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CheckoutPage from '@/app/checkout/page';

const mockReplace = jest.fn();
const mockFetch = jest.fn();
const PRODUCT_ID = '550e8400-e29b-41d4-a716-446655440002';

const jsonResponse = (data: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => data,
});

const mockCartItems = [{
  product_id: PRODUCT_ID,
  name: 'Produit test',
  slug: 'produit-test',
  image: null,
  selling_price: 4000,
  supplier_price: 2000,
  deposit_rate: 50,
  deposit_amount: 2000,
  remaining_amount: 2000,
  quantity: 1,
  stock: 10,
  vendor_id: '550e8400-e29b-41d4-a716-446655440001',
  vendor_name: 'Vendeur test',
}];

let mockQuoteData: Record<string, unknown>;

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

jest.mock('@/hooks/use-cart', () => ({
  useCart: () => ({
    items: mockCartItems,
    getSubtotal: () => 4000,
    getDeposit: () => 2000,
    getRemaining: () => 2000,
    getVendorId: () => '550e8400-e29b-41d4-a716-446655440001',
  }),
}));

jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: null, profile: null }),
}));

const quotePayload = () => ({
  success: true,
  data: {
    items: [{
      product_id: PRODUCT_ID,
      name: 'Produit test',
      unit_price: 3500,
      quantity: 1,
      line_total: 3500,
      available_stock: 10,
    }],
    subtotal: 3500,
    delivery: { required: false, zone_id: null, zone_name: null, city: null, country: 'BJ', fee: 0 },
    delivery_fee: 0,
    total: 3500,
    currency: 'XOF',
    payment_model: 'full_payment',
    deposit_rate: 100,
    deposit_amount: 3500,
    remaining_amount: 0,
    stock_changed: false,
    stock_issues: [],
    warnings: [],
    quoted_at: '2026-11-30T12:00:00.000Z',
    ...mockQuoteData,
  },
});

describe('BIZ-002 / BIZ-003 — devis autoritatif dans le checkout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuoteData = {};
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: mockFetch.mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/cart/quote') {
          return Promise.resolve(jsonResponse(quotePayload()));
        }
        if (url === '/api/geography/countries') {
          return Promise.resolve(jsonResponse({
            success: true,
            data: [
              { code: 'BJ', name: 'Bénin', internationalName: 'Benin', callingCode: '229', flag: '🇧🇯', continent: 'Afrique', subregion: "Afrique de l'Ouest" },
            ],
          }));
        }
        if (url.startsWith('/api/geography/regions?country=')) {
          return Promise.resolve(jsonResponse({ success: true, data: [] }));
        }
        if (url.startsWith('/api/geography/cities?country=')) {
          return Promise.resolve(jsonResponse({ success: true, data: [] }));
        }
        if (url.startsWith('/api/delivery-zones?cities=1&country=')) {
          return Promise.resolve(jsonResponse({ success: true, data: [] }));
        }
        if (url.startsWith('/api/payment/methods')) {
          return Promise.resolve(jsonResponse({
            success: true,
            data: { paymentMethods: [{ id: 'test-provider', displayName: 'Test paiement' }] },
          }));
        }
        if (url === '/api/products/stock') {
          return Promise.resolve(jsonResponse({ success: true, issues: [] }));
        }
        if (url === '/api/orders') {
          return Promise.resolve(jsonResponse({
            success: true,
            data: {
              order_id: '550e8400-e29b-41d4-a716-446655440003',
              order_number: 'CMD-TEST',
              tracking_token: '550e8400-e29b-41d4-a716-446655440004',
            },
          }));
        }
        throw new Error(`Unexpected checkout request: ${url}`);
      }),
    });
    HTMLElement.prototype.scrollIntoView = jest.fn();
  });

  const fillForm = (container: HTMLElement) => {
    fireEvent.click(screen.getByLabelText('Retrait'));
    fireEvent.change(screen.getByLabelText('Nom complet *'), { target: { value: 'Jean Dupont' } });
    fireEvent.change(container.querySelector('#phone')!, { target: { value: '01020304' } });
  };

  it('rafraîchit le résumé avec le devis serveur et affiche l’écart de prix', async () => {
    const { container } = render(<CheckoutPage />);
    fillForm(container);
    expect(await screen.findByText(/Écart de prix/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Payer intégralement 3\s*500 FCFA/ })).toBeInTheDocument();

    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining('/paiement?order=CMD-TEST')));

    const quoteRequests = mockFetch.mock.calls.filter(([url]) => url === '/api/cart/quote');
    expect(quoteRequests.length).toBeGreaterThan(0);
    const quoteRequest = quoteRequests[quoteRequests.length - 1];
    expect(JSON.parse((quoteRequest[1] as RequestInit).body as string)).toEqual({
      items: [{ product_id: PRODUCT_ID, quantity: 1 }],
      delivery_required: false,
      delivery_zone_id: null,
      country: 'BJ',
      city: null,
    });
    const orderRequest = mockFetch.mock.calls.find(([url]) => url === '/api/orders');
    const orderBody = JSON.parse(orderRequest![1].body);
    expect(orderBody).not.toHaveProperty('amount');
    expect(orderBody).not.toHaveProperty('total');
    expect(orderBody.items).toEqual([{ product_id: PRODUCT_ID, quantity: 1 }]);
  }, 15000);

  it('avertit explicitement quand le stock a changé depuis le panier', async () => {
    mockQuoteData = {
      stock_changed: true,
      stock_issues: [{ product_id: PRODUCT_ID, name: 'Produit test', requested: 1, available: 0 }],
      warnings: ['Produit test : 1 demandé(s), 0 en stock.'],
    };
    const { container } = render(<CheckoutPage />);
    fillForm(container);
    expect(await screen.findByText(/Les stocks ont changé/)).toBeInTheDocument();
    expect(screen.getByText(/0 en stock/)).toBeInTheDocument();

    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(screen.getAllByText(/Les stocks ont changé/).length).toBeGreaterThan(0));
    expect(mockFetch).not.toHaveBeenCalledWith('/api/orders', expect.anything());
  }, 15000);
});
