import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CheckoutPage from '../page';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockFetch = jest.fn();

const mockCartItems = [{
  product_id: '550e8400-e29b-41d4-a716-446655440002',
  name: 'Produit test',
  slug: 'produit-test',
  image: null,
  selling_price: 4000,
  supplier_price: 2000,
  deposit_rate: 100,
  deposit_amount: 4000,
  remaining_amount: 0,
  quantity: 1,
  stock: 10,
  vendor_id: '550e8400-e29b-41d4-a716-446655440001',
  vendor_name: 'Vendeur test',
}];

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

describe('checkout minimaliste', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: mockFetch.mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/cart/quote') {
          return Promise.resolve(jsonResponse({
            success: true,
            data: {
              items: [{
                product_id: mockCartItems[0].product_id,
                name: mockCartItems[0].name,
                unit_price: mockCartItems[0].selling_price,
                quantity: 1,
                line_total: 4000,
                available_stock: 10,
              }],
              subtotal: 4000,
              delivery: {
                required: false,
                zone_id: null,
                zone_name: null,
                city: null,
                country: 'BJ',
                fee: 0,
              },
              delivery_fee: 0,
              total: 4000,
              currency: 'XOF',
              payment_model: 'full_payment',
              deposit_rate: 100,
              deposit_amount: 4000,
              remaining_amount: 0,
              stock_changed: false,
              stock_issues: [],
              warnings: [],
              quoted_at: '2026-12-03T00:00:00.000Z',
            },
          }));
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
  });

  it('shows the minimalist form with name, phone, address and optional email', async () => {
    render(<CheckoutPage />);
    // Attendre le chargement du quote
    await screen.findByText('Produit test × 1');
    expect(screen.getByLabelText('Nom complet *')).toBeInTheDocument();
    expect(screen.getByLabelText('Numéro de téléphone *')).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse de livraison *')).toBeInTheDocument();
    expect(screen.getByLabelText('Email (facultatif)')).toBeInTheDocument();
  });

  it('shows required-field errors when submitting empty', async () => {
    render(<CheckoutPage />);
    await screen.findByText('Produit test × 1');
    fireEvent.submit(document.querySelector('form')!);
    expect(screen.getByText('Veuillez saisir votre nom complet.')).toBeInTheDocument();
    expect(screen.getByText('Veuillez saisir un numéro de téléphone valide.')).toBeInTheDocument();
    expect(screen.getByText('Veuillez saisir votre adresse de livraison.')).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalledWith('/api/orders', expect.anything());
  });

  it('creates an order with minimal data on valid submit', async () => {
    render(<CheckoutPage />);
    await screen.findByText('Produit test × 1');
    fireEvent.change(screen.getByLabelText('Nom complet *'), { target: { value: 'Jean-Baptiste Dupont' } });
    // Le champ téléphone du PhoneInput a un id "phone" par défaut
    const phoneInput = document.querySelector('#phone') as HTMLInputElement;
    fireEvent.change(phoneInput, { target: { value: '01020304' } });
    fireEvent.change(screen.getByLabelText('Adresse de livraison *'), { target: { value: 'Cotonou, Plateau' } });
    fireEvent.submit(document.querySelector('form')!);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/orders', expect.objectContaining({ method: 'POST' }));
    });
    const orderRequest = mockFetch.mock.calls.find(([url]) => url === '/api/orders');
    expect(JSON.parse(orderRequest[1].body)).toMatchObject({
      customer_name: 'Jean-Baptiste Dupont',
      customer_phone: expect.any(String),
      delivery_address: 'Cotonou, Plateau',
      items: [{ product_id: mockCartItems[0].product_id, quantity: 1 }],
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/confirmation'));
  });
});
