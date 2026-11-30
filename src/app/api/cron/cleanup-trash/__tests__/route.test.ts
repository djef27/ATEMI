/** @jest-environment node */

import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/cron/cleanup-trash/route';
import { createAdminSupabaseClient } from '@/lib/supabase/server';

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({
    allowed: true,
    remaining: 9,
    retryAfterMs: 0,
    reason: 'ok',
  }),
  RATE_LIMIT_CONFIGS: { general: {} },
}));

const LOCAL_FLAG = 'ALLOW_UNAUTHENTICATED_CRON_LOCALLY';

// @types/node declares NODE_ENV readonly; tests must override it explicitly.
const mutableEnv = process.env as unknown as Record<string, string | undefined>;

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  VERCEL_ENV: process.env.VERCEL_ENV,
  CRON_SECRET: process.env.CRON_SECRET,
  [LOCAL_FLAG]: process.env[LOCAL_FLAG],
};

function restoreEnv() {
  Object.entries(ORIGINAL_ENV).forEach(([key, value]) => {
    if (value === undefined) delete mutableEnv[key];
    else mutableEnv[key] = value;
  });
}

function mockSupabase() {
  const productsQuery = {
    select: jest.fn().mockReturnThis(),
    not: jest.fn().mockReturnThis(),
    lte: jest.fn().mockResolvedValue({ data: [], error: null }),
  };
  const idempotencyQuery = {
    delete: jest.fn().mockReturnThis(),
    lt: jest.fn().mockResolvedValue({ count: 0, error: null }),
  };
  (createAdminSupabaseClient as jest.Mock).mockReturnValue({
    from: jest.fn((table: string) => table === 'products' ? productsQuery : idempotencyQuery),
  });
  return { productsQuery, idempotencyQuery };
}

function cronRequest(authorization?: string) {
  return new NextRequest('http://localhost/api/cron/cleanup-trash', {
    headers: authorization ? { authorization } : {},
  });
}

describe('AUTH-006 / API-007: /api/cron/cleanup-trash', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.CRON_SECRET;
    delete process.env.VERCEL_ENV;
    delete process.env[LOCAL_FLAG];
    mutableEnv.NODE_ENV = 'test';
    mockSupabase();
  });

  afterAll(() => restoreEnv());

  it('fails closed when Vercel production has no CRON_SECRET', async () => {
    mutableEnv.NODE_ENV = 'test';
    process.env.VERCEL_ENV = 'production';

    const response = await GET(cronRequest());

    expect(response.status).toBe(500);
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it('fails closed when Node production has no CRON_SECRET', async () => {
    mutableEnv.NODE_ENV = 'production';

    const response = await POST(cronRequest());

    expect(response.status).toBe(500);
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it('rejects a wrong bearer even with the same length as the secret', async () => {
    mutableEnv.NODE_ENV = 'production';
    process.env.CRON_SECRET = 'unit-test-cron-secret';

    const response = await GET(cronRequest('Bearer wrong-cron-secretxxxx'));

    expect(response.status).toBe(401);
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it('runs with the correct bearer in a deployed environment', async () => {
    mutableEnv.NODE_ENV = 'production';
    process.env.CRON_SECRET = 'unit-test-cron-secret';

    const response = await GET(cronRequest('Bearer unit-test-cron-secret'));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true });
    expect(createAdminSupabaseClient).toHaveBeenCalled();
  });

  it('allows an unauthenticated local test run only outside deployed environments', async () => {
    mutableEnv.NODE_ENV = 'test';

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(createAdminSupabaseClient).toHaveBeenCalled();
  });

  it('honours the documented local opt-in outside deployment', async () => {
    mutableEnv.NODE_ENV = 'development';
    process.env[LOCAL_FLAG] = '1';

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(createAdminSupabaseClient).toHaveBeenCalled();
  });

  it('never honours the local opt-in on a deployed environment', async () => {
    mutableEnv.NODE_ENV = 'development';
    process.env.VERCEL_ENV = 'production';
    process.env[LOCAL_FLAG] = '1';

    const response = await GET(cronRequest());

    expect(response.status).toBe(500);
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });
});
