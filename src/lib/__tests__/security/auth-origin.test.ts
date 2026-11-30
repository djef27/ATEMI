/** @jest-environment node */

import { isAllowedOrigin } from '@/lib/auth-helpers';

jest.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: jest.fn(),
  createAdminSupabaseClient: jest.fn(),
}));

// @types/node declares NODE_ENV readonly; tests must override it explicitly.
const mutableEnv = process.env as unknown as Record<string, string | undefined>;

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  VERCEL_URL: process.env.VERCEL_URL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  CONTEXT: process.env.CONTEXT,
  URL: process.env.URL,
  DEPLOY_PRIME_URL: process.env.DEPLOY_PRIME_URL,
};

function restoreEnv() {
  Object.entries(ORIGINAL_ENV).forEach(([key, value]) => {
    if (value === undefined) delete mutableEnv[key];
    else mutableEnv[key] = value;
  });
}

function clearDeploymentEnv() {
  ['VERCEL_URL', 'VERCEL_ENV', 'CONTEXT', 'URL', 'DEPLOY_PRIME_URL'].forEach(
    (key) => delete mutableEnv[key]
  );
}

function fakeRequest(headers: Record<string, string>): Request {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  );
  return {
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
  } as unknown as Request;
}

describe('AUTH-003 / API-008: isAllowedOrigin', () => {
  afterEach(() => {
    restoreEnv();
    jest.restoreAllMocks();
  });

  it('refuses a development request without Origin or Referer', () => {
    clearDeploymentEnv();
    mutableEnv.NODE_ENV = 'development';
    process.env.NEXT_PUBLIC_APP_URL = 'https://boutique.example';

    expect(isAllowedOrigin(fakeRequest({}))).toBe(false);
  });

  it('refuses a foreign Origin outside production too', () => {
    clearDeploymentEnv();
    mutableEnv.NODE_ENV = 'development';
    process.env.NEXT_PUBLIC_APP_URL = 'https://boutique.example';

    expect(isAllowedOrigin(fakeRequest({ origin: 'https://evil.example' }))).toBe(false);
  });

  it('keeps the explicit test bypass', () => {
    clearDeploymentEnv();
    mutableEnv.NODE_ENV = 'test';

    expect(isAllowedOrigin(fakeRequest({}))).toBe(true);
  });

  it('accepts an allowed Origin and Referer', () => {
    clearDeploymentEnv();
    mutableEnv.NODE_ENV = 'production';
    process.env.NEXT_PUBLIC_APP_URL = 'https://boutique.example';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project.supabase.co';

    expect(isAllowedOrigin(fakeRequest({ origin: 'https://boutique.example/path' }))).toBe(true);
    expect(isAllowedOrigin(fakeRequest({ referer: 'https://project.supabase.co/docs' }))).toBe(true);
  });

  it('refuses everything when no allowed origin can be resolved', () => {
    clearDeploymentEnv();
    mutableEnv.NODE_ENV = 'production';
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.VERCEL_ENV = 'production';
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(isAllowedOrigin(fakeRequest({ origin: 'https://boutique.example' }))).toBe(false);
    expect(log).toHaveBeenCalled();
  });
});
