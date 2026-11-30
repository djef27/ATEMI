/** @jest-environment node */

import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { GET, PATCH, DELETE } from '../route';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';

jest.mock('@/lib/supabase/server', () => ({
  createAdminSupabaseClient: jest.fn(),
  createServerSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(),
  RATE_LIMIT_CONFIGS: {
    adminMutation: { windowMs: 60_000, max: 30, keyPrefix: 'rl:admin:' },
  },
}));

jest.mock('@/lib/app-url', () => ({ getAppUrl: jest.fn(() => 'http://localhost:3000') }));

const mockGetUser = jest.fn();
const mockProfileSingle = jest.fn();

function setupAuth() {
  const profileQuery = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: mockProfileSingle,
  };
  (createServerSupabaseClient as jest.Mock).mockReturnValue({
    auth: { getUser: mockGetUser },
    from: jest.fn(() => profileQuery),
  });
  (createAdminSupabaseClient as jest.Mock).mockReturnValue({ from: jest.fn() });
}

const makeRequest = () =>
  new NextRequest('http://localhost/api/admin/vendeurs/550e8400-e29b-41d4-a716-446655440001', {
    method: 'GET',
    headers: { origin: 'http://localhost:3000' },
  });

const routeContext = { params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440001' }) };

describe('admin vendor route uses withAdminAuth (API-005)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'admin-user-1' } }, error: null });
    mockProfileSingle.mockResolvedValue({ data: { role: 'admin', is_active: true }, error: null });
    setupAuth();
  });

  it('rate-limits GET by authenticated user id and returns 429', async () => {
    (checkRateLimit as jest.Mock).mockResolvedValue({
      allowed: false,
      remaining: 0,
      retryAfterMs: 5_000,
      reason: 'limited',
    });

    const response = await GET(makeRequest(), routeContext);

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('5');
    expect(checkRateLimit).toHaveBeenCalledWith('admin-user-1', RATE_LIMIT_CONFIGS.adminMutation);
  });

  it('wraps GET, PATCH and DELETE with withAdminAuth (no manual auth/origin checks)', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/admin/vendeurs/[id]/route.ts'),
      'utf-8'
    );
    expect(source.match(/withAdminAuth\(/g)).toHaveLength(3);
    expect(source).not.toMatch(/requireAdminAuth\(/);
    expect(source).not.toMatch(/isAllowedOrigin\(/);
  });
});
