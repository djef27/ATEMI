import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CheckoutPage from '@/app/checkout/page';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockFetch = jest.fn();
const PRODUCT_ID = '550e8400-e29b-41d4-a716-446655440002';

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
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

jest.mock('@/stores/cart', () => ({
  useCart: (selector: any) => selector({ items: mockCartItems }),
}));

const jsonResponse = (data: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => data,
});

// Devis serveur : prix différents du panier local (4000 vs 3500)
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
    delivery: { required: false, zone_id: null, zone_name: null, city: null, country: null, fee: 0 },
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

describe('BIZ-002 / BIZ-003 — devis autoritatif dans le checkout minimaliste', () => {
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
    fireEvent.change(screen.getByLabelText('Nom complet *'), { target: { value: 'Jean Dupont' } });
    fireEvent.change(container.querySelector('#phone')!, { target: { value: '01020304' } });
    fireEvent.change(screen.getByLabelText('Adresse de livraison *'), { target: { value: 'Cotonou, Plateau' } });
  };

  it('rafraîchit le résumé avec le devis serveur et affiche l’écart de prix', async () => {
    const { container } = render(<CheckoutPage />);
    // Le devis serveur (3 500) diffère du panier local (4 000) : l'écart est signalé.
    expect(await screen.findByText(/Écart de prix/)).toBeInTheDocument();
    // Le résumé affiche les montants du devis serveur (jamais ceux du panier local).
    expect(screen.getAllByText(/3\s*500 FCFA/).length).toBeGreaterThan(0);

    // Le client n'envoie que des identifiants/quantités au devis.
    const quoteRequests = mockFetch.mock.calls.filter(([url]) => url === '/api/cart/quote');
    expect(quoteRequests.length).toBeGreaterThan(0);
    const quoteRequest = quoteRequests[quoteRequests.length - 1];
    expect(JSON.parse((quoteRequest[1] as RequestInit).body as string)).toEqual({
      items: [{ product_id: PRODUCT_ID, quantity: 1 }],
      delivery_required: false,
    });

    fillForm(container);
    fireEvent.submit(container.querySelector('form')!);

    await waitFor(() => expect(mockFetch).toHaveBeenCalledWith('/api/orders', expect.objectContaining({ method: 'POST' })));
    const orderRequest = mockFetch.mock.calls.find(([url]) => url === '/api/orders');
    // La commande est appelée avec une clé d'idempotence (double-soumission protégée).
    expect((orderRequest![1] as RequestInit).headers).toMatchObject({
      'Idempotency-Key': expect.stringMatching(/^order-.+$/),
    });
    const orderBody = JSON.parse(orderRequest![1].body);
    expect(orderBody).toMatchObject({
      customer_name: 'Jean Dupont',
      customer_phone: '01020304',
      customer_email: null,
      delivery_address: 'Cotonou, Plateau',
      items: [{ product_id: PRODUCT_ID, quantity: 1 }],
    });
    expect(orderBody).not.toHaveProperty('amount');
    expect(orderBody).not.toHaveProperty('total');
    expect(mockPush).toHaveBeenCalledWith('/confirmation');
  }, 15000);

  it('avertit explicitement quand le stock a changé depuis le panier', async () => {
    mockQuoteData = {
      stock_changed: true,
      stock_issues: [{ product_id: PRODUCT_ID, name: 'Produit test', requested: 1, available: 0, reason: 'rupture' }],
      warnings: ['Produit test : 1 demandé(s), 0 en stock.'],
    };
    const { container } = render(<CheckoutPage />);
    expect(await screen.findByText(/Les stocks ont changé/)).toBeInTheDocument();
    expect(screen.getByText(/0 en stock/)).toBeInTheDocument();

    fillForm(container);
    fireEvent.submit(container.querySelector('form')!);

    // Aucune commande ne doit être créée pendant une rupture de stock.
    expect(mockFetch.mock.calls.some(([url]) => url === '/api/orders')).toBe(false);
    // Le message explicite est affiché.
    expect(await screen.findByText(/Modifiez votre panier/)).toBeInTheDocument();
  }, 15000);
});
