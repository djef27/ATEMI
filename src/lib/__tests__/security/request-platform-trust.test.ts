/** @jest-environment node */

import { getClientIp } from '@/lib/request';

/** Minimal header-only request: no network, no Next runtime needed. */
const fakeRequest = (headers: Record<string, string>) => {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  );
  return {
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
  } as unknown as Parameters<typeof getClientIp>[0];
};

const originalVercel = process.env.VERCEL;

describe('getClientIp — platform header trust (API-001 / AUTH-004)', () => {
  afterEach(() => {
    if (originalVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = originalVercel;
  });

  it('ignores a forged x-vercel-forwarded-for outside Vercel (fail closed)', () => {
    delete process.env.VERCEL;
    expect(getClientIp(fakeRequest({
      'x-vercel-forwarded-for': '203.0.113.9',
      'x-forwarded-for': '198.51.100.4',
    }))).toBe('anonymous');
  });

  it('ignores the header when VERCEL has any other value', () => {
    process.env.VERCEL = '0';
    expect(getClientIp(fakeRequest({ 'x-vercel-forwarded-for': '203.0.113.9' }))).toBe('anonymous');
  });

  it('accepts a single valid IP only when VERCEL=1', () => {
    process.env.VERCEL = '1';
    expect(getClientIp(fakeRequest({
      'x-vercel-forwarded-for': '203.0.113.10',
      'x-forwarded-for': '198.51.100.4, 198.51.100.9',
    }))).toBe('203.0.113.10');
  });

  it('rejects comma-separated, malformed and empty values even on Vercel', () => {
    process.env.VERCEL = '1';
    expect(getClientIp(fakeRequest({ 'x-vercel-forwarded-for': '203.0.113.10, 10.0.0.1' }))).toBe('anonymous');
    expect(getClientIp(fakeRequest({ 'x-vercel-forwarded-for': 'not-an-ip' }))).toBe('anonymous');
    expect(getClientIp(fakeRequest({ 'x-vercel-forwarded-for': '   ' }))).toBe('anonymous');
    expect(getClientIp(fakeRequest({ 'x-forwarded-for': '203.0.113.10' }))).toBe('anonymous');
  });
});
