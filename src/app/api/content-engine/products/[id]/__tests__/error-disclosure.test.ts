/** @jest-environment node */

import { NextRequest } from 'next/server';
import { POST as postAnalyzeRoute } from '../analyze/route';
import { POST as postConceptsRoute } from '../concepts/route';
import { fetchProductForAnalysis } from '@/lib/ai-engine/text/product-analyzer';
import { getProductTruth } from '@/lib/ai-engine/text/product-truth';

jest.mock('@/lib/ai-engine/config/feature-flag', () => ({
  withContentAdminAuth: (handler: unknown) => handler,
}));

jest.mock('@/lib/supabase/server', () => ({ createAdminSupabaseClient: jest.fn() }));
jest.mock('@/lib/ai-engine/text/product-analyzer', () => ({
  analyzeProduct: jest.fn(),
  fetchProductForAnalysis: jest.fn(),
}));
jest.mock('@/lib/ai-engine/text/product-truth', () => ({
  createProductTruth: jest.fn(),
  getProductTruth: jest.fn(),
}));
jest.mock('@/lib/ai-engine/text/content-strategy', () => ({ generateContentPlan: jest.fn() }));

type ContentRouteHandler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string>> }
) => Promise<Response>;

const oneArg = (handler: ContentRouteHandler) =>
  (request: NextRequest): Promise<Response> => handler(request, { params: Promise.resolve({}) });

const postAnalyze = oneArg(postAnalyzeRoute);
const postConcepts = oneArg(postConceptsRoute);

const UUID = '550e8400-e29b-41d4-a716-446655440001';
const req = (path: string) =>
  new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });

describe('content-engine error disclosure (API-010)', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => errorSpy.mockRestore());

  const cases: Array<[string, () => Promise<Response>, () => void, string]> = [
    ['analyze', () => postAnalyze(req(`/api/content-engine/products/${UUID}/analyze`)), () => {
      (fetchProductForAnalysis as jest.Mock).mockRejectedValue(new Error('supabase: permission denied for table products'));
    }, 'Erreur lors de l\'analyse'],
    ['concepts', () => postConcepts(req(`/api/content-engine/products/${UUID}/concepts`)), () => {
      (getProductTruth as jest.Mock).mockRejectedValue(new Error('supabase: secret connection detail'));
    }, 'Erreur lors de la génération'],
  ];

  it.each(cases)('%s logs the raw error with a correlation id but returns a generic message', async (_label, invoke, arrange, genericMessage) => {
    arrange();

    const response = await invoke();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error).toBe(genericMessage);
    expect(JSON.stringify(body)).not.toContain('supabase:');
    expect(errorSpy).toHaveBeenCalled();
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).toContain('supabase:');
    expect(logged).toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  });
});
