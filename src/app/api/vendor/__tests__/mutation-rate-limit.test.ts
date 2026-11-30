/** @jest-environment node */

import { NextRequest } from 'next/server';
import { PATCH as patchProduct, DELETE as deleteProduct } from '../produits/[id]/route';
import { POST as restoreProduct } from '../produits/[id]/restore/route';
import { PATCH as patchOrder } from '../orders/[id]/route';
import { POST as postMedia } from '../../media/route';
import { PATCH as patchMedia, DELETE as deleteMedia } from '../../media/[id]/route';
import {
  requireVendorAuth,
  requireProductOwner,
  requireMediaOwner,
} from '@/lib/auth-helpers';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';

jest.mock('@/lib/auth-helpers', () => ({
  requireVendorAuth: jest.fn(),
  requireProductOwner: jest.fn(),
  requireMediaOwner: jest.fn(),
  isAllowedOrigin: jest.fn(() => true),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(),
  RATE_LIMIT_CONFIGS: {
    vendorProductMutation: { windowMs: 60_000, max: 20, keyPrefix: 'rl:vendor:product:' },
  },
}));

const ID = '550e8400-e29b-41d4-a716-446655440001';
const routeContext = { params: Promise.resolve({ id: ID }) };

const request = (method: string, body: unknown = {}) =>
  new NextRequest(`http://localhost/api/vendor/test/${ID}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const mediaBody = {
  product_id: ID,
  media: [{ image_url: 'https://example.com/photo.jpg' }],
};

const orderBody = { status: 'vendor_processing' };

const mutations: Array<[string, () => Promise<Response>]> = [
  ['vendor product PATCH', () => patchProduct(request('PATCH', { stock: 5 }), routeContext)],
  ['vendor product DELETE', () => deleteProduct(request('DELETE'), routeContext)],
  ['vendor product restore POST', () => restoreProduct(request('POST'), routeContext)],
  ['vendor order PATCH', () => patchOrder(request('PATCH', orderBody), routeContext)],
  ['media POST', () => postMedia(request('POST', mediaBody))],
  ['media PATCH', () => patchMedia(request('PATCH', { alt_text: 'x' }), routeContext)],
  ['media DELETE', () => deleteMedia(request('DELETE'), routeContext)],
];

describe('vendor/media mutation rate limits (API-006)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireVendorAuth as jest.Mock).mockResolvedValue({
      vendorId: 'vendor-1',
      isAdmin: false,
      supabase: { from: jest.fn(), rpc: jest.fn() },
    });
    (requireProductOwner as jest.Mock).mockResolvedValue({ product: { id: ID } });
    (requireMediaOwner as jest.Mock).mockResolvedValue({ image: { id: ID, product_id: ID } });
    (checkRateLimit as jest.Mock).mockResolvedValue({
      allowed: false,
      remaining: 0,
      retryAfterMs: 3_000,
      reason: 'limited',
    });
  });

  it.each(mutations)('%s returns 429 and never reaches the mutation', async (_label, invoke) => {
    const response = await invoke();

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('3');
    expect(await response.json()).toMatchObject({
      success: false,
      error: 'Trop de requêtes. Réessayez dans 3s',
    });
    expect(checkRateLimit).toHaveBeenCalledWith('vendor-1', RATE_LIMIT_CONFIGS.vendorProductMutation);
  });

  it('still enforces product ownership when the rate limit allows the request', async () => {
    (checkRateLimit as jest.Mock).mockResolvedValue({
      allowed: true,
      remaining: 19,
      retryAfterMs: 0,
      reason: 'ok',
    });
    (requireProductOwner as jest.Mock).mockResolvedValue({
      error: new Response(JSON.stringify({ success: false, error: 'Accès refusé' }), {
        status: 403,
      }),
    });

    const response = await patchProduct(request('PATCH', { stock: 5 }), routeContext);

    expect(response.status).toBe(403);
    expect(requireProductOwner).toHaveBeenCalled();
  });
});
