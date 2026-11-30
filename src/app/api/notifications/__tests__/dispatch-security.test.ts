/** @jest-environment node */

import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { GET, POST } from '../dispatch/route';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { dispatchPendingNotifications } from '@/lib/notifications/dispatcher';
import { requireAdminAuth } from '@/lib/auth-helpers';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(),
  createServerSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/notifications/dispatcher', () => ({
  dispatchPendingNotifications: jest.fn(),
}));

jest.mock('@/lib/auth-helpers', () => ({
  isAllowedOrigin: jest.fn(() => true),
  requireAdminAuth: jest.fn(),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(),
  RATE_LIMIT_CONFIGS: { general: { windowMs: 60_000, max: 60, keyPrefix: 'rl:general:' } },
}));

jest.mock('@/lib/request', () => ({ getClientIp: jest.fn(() => '203.0.113.7') }));

jest.mock('@/lib/app-url', () => ({ getAppUrl: jest.fn(() => 'http://localhost:3000') }));

const SECRET = 'test-cron-secret-123';
const ALLOWED = { allowed: true, remaining: 59, retryAfterMs: 0, reason: 'ok' };
const DENIED = { allowed: false, remaining: 0, retryAfterMs: 4_000, reason: 'limited' };

const adminRequest = () =>
  new NextRequest('http://localhost/api/notifications/dispatch', {
    method: 'GET',
    headers: { origin: 'http://localhost:3000' },
  });

const cronRequest = (method: string, bearer: string) =>
  new NextRequest('http://localhost/api/notifications/dispatch', {
    method,
    headers: { authorization: `Bearer ${bearer}` },
  });

describe('notifications dispatch hardening', () => {
  const originalSecret = process.env.CRON_SECRET;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CRON_SECRET = SECRET;
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (requireAdminAuth as jest.Mock).mockResolvedValue({ supabase: { from: jest.fn() } });
    (dispatchPendingNotifications as jest.Mock).mockResolvedValue({
      claimed: 1, sent: 1, retried: 0, failed: 0,
    });
    (checkRateLimit as jest.Mock).mockResolvedValue(ALLOWED);
  });

  afterEach(() => {
    errorSpy.mockRestore();
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  it('API-004: never returns the Supabase error message, but logs it with a correlation id', async () => {
    const dbDetail = 'permission denied for table notifications';
    const secondEq = jest.fn().mockResolvedValue({ count: null, error: { message: dbDetail } });
    const supabase = {
      from: jest.fn(() => ({
        select: jest.fn(() => ({ eq: jest.fn(() => ({ eq: secondEq })) })),
      })),
    };
    (requireAdminAuth as jest.Mock).mockResolvedValue({ supabase });

    const response = await GET(adminRequest());
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(JSON.stringify(body)).not.toContain(dbDetail);
    expect(body.error).toBe('Erreur interne du serveur');
    expect(errorSpy).toHaveBeenCalled();
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).toContain(dbDetail);
    expect(logged).toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  });

  it('API-007: rate-limits the cron bearer before dispatching', async () => {
    (checkRateLimit as jest.Mock).mockResolvedValue(DENIED);

    const response = await POST(cronRequest('POST', SECRET));

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('4');
    expect(dispatchPendingNotifications).not.toHaveBeenCalled();
    const [key, config] = (checkRateLimit as jest.Mock).mock.calls[0];
    expect(key).toContain('cron');
    expect(config).toBe(RATE_LIMIT_CONFIGS.general);
  });

  it('API-007: rate-limits the cron GET path too', async () => {
    (checkRateLimit as jest.Mock).mockResolvedValue(DENIED);
    (createAdminSupabaseClient as jest.Mock).mockReturnValue({ from: jest.fn() });

    const response = await GET(cronRequest('GET', SECRET));

    expect(response.status).toBe(429);
    expect(dispatchPendingNotifications).not.toHaveBeenCalled();
  });

  it('API-007: compares the static bearer with timingSafeEqual, not a plain string comparison', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/notifications/dispatch/route.ts'),
      'utf-8'
    );
    expect(source).toContain('timingSafeEqual');
    expect(source).not.toMatch(/headers\.get\(['"]authorization['"]\)\s*===/);
  });
});
