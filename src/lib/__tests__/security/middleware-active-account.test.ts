/** @jest-environment node */

import { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { updateSession } from '@/lib/supabase/middleware';

jest.mock('@supabase/ssr', () => ({
  createServerClient: jest.fn(),
}));

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function mockSession(profile: { role: string; is_active: boolean }) {
  const single = jest.fn().mockResolvedValue({ data: profile, error: null });
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single,
  };
  (createServerClient as jest.Mock).mockReturnValue({
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
    },
    from: jest.fn(() => query),
  });
  return query;
}

describe('AUTH-002: middleware must reject deactivated accounts', () => {
  beforeAll(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'unit-test-anon-key';
  });

  afterAll(() => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ['/admin', 'admin'],
    ['/vendor', 'vendor'],
    ['/driver', 'driver'],
  ])('refuses an inactive %s account (%s)', async (path, role) => {
    const query = mockSession({ role, is_active: false });

    const response = await updateSession(new NextRequest(`http://localhost${path}`));

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location') ?? '').pathname).toBe('/');
    expect(query.select).toHaveBeenCalledWith(expect.stringContaining('is_active'));
  });

  it('keeps an active admin on /admin', async () => {
    mockSession({ role: 'admin', is_active: true });

    const response = await updateSession(new NextRequest('http://localhost/admin'));

    expect(response.status).toBe(200);
  });
});
