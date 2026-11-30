/** @jest-environment node */

import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { withAdminAuth } from '@/lib/auth-helpers';
import { GET } from '@/app/api/admin/env-status/route';

jest.mock('@/lib/auth-helpers', () => ({
  withAdminAuth: jest.fn((handler: (request: NextRequest) => Promise<Response>) => handler),
}));

const ENV_VARIABLES = [
  'OPENAI_API_KEY',
  'ELEVENLABS_API_KEY',
  'TIKTOK_CLIENT_KEY',
  'FACEBOOK_APP_ID',
] as const;

const SENTINELS: Record<(typeof ENV_VARIABLES)[number], string> = {
  OPENAI_API_KEY: 'sk-test-openai-sentinel-do-not-leak',
  ELEVENLABS_API_KEY: 'elevenlabs-sentinel-do-not-leak',
  TIKTOK_CLIENT_KEY: 'tiktok-sentinel-do-not-leak',
  FACEBOOK_APP_ID: 'facebook-sentinel-do-not-leak',
};

const originalValues = Object.fromEntries(
  ENV_VARIABLES.map((name) => [name, process.env[name]])
) as Record<(typeof ENV_VARIABLES)[number], string | undefined>;

describe('ARCH-007 — admin environment status route', () => {
  afterEach(() => {
    for (const name of ENV_VARIABLES) {
      if (originalValues[name] === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = originalValues[name];
      }
    }
    (withAdminAuth as jest.Mock).mockClear();
  });

  it('is protected by the shared admin auth wrapper', () => {
    expect(withAdminAuth).toHaveBeenCalled();
  });

  it('returns only booleans and never any environment value', async () => {
    for (const name of ENV_VARIABLES) {
      process.env[name] = SENTINELS[name];
    }

    const response = await GET(
      new NextRequest('http://localhost/api/admin/env-status'),
      { params: Promise.resolve({}) }
    );

    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body).toEqual({
      success: true,
      data: {
        OPENAI_API_KEY: true,
        ELEVENLABS_API_KEY: true,
        TIKTOK_CLIENT_KEY: true,
        FACEBOOK_APP_ID: true,
      },
    });

    const serialized = JSON.stringify(body);
    for (const sentinel of Object.values(SENTINELS)) {
      expect(serialized).not.toContain(sentinel);
    }
  });

  it('reports missing variables as false without echoing anything', async () => {
    for (const name of ENV_VARIABLES) {
      delete process.env[name];
    }

    const response = await GET(
      new NextRequest('http://localhost/api/admin/env-status'),
      { params: Promise.resolve({}) }
    );
    const body = await response.json();

    expect(Object.values(body.data).every((value) => value === false)).toBe(true);
  });

  it('makes the settings page consume the status route instead of reading server env vars', () => {
    const page = fs.readFileSync(
      path.join(process.cwd(), 'src/app/admin/content/settings/page.tsx'),
      'utf-8'
    );

    expect(page).toContain("fetch('/api/admin/env-status')");
    expect(page).not.toMatch(
      /process\.env\.(OPENAI_API_KEY|ELEVENLABS_API_KEY|TIKTOK_CLIENT_KEY|FACEBOOK_APP_ID)/
    );
  });
});
