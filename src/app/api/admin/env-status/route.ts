import { NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/auth-helpers';

const ENV_VARIABLES = [
  'OPENAI_API_KEY',
  'ELEVENLABS_API_KEY',
  'TIKTOK_CLIENT_KEY',
  'FACEBOOK_APP_ID',
] as const;

/**
 * Server-side presence flags for the settings page. Only booleans leave the
 * server: environment values are never serialized into the response.
 */
export const GET = withAdminAuth(async () => {
  const data = ENV_VARIABLES.reduce<Record<string, boolean>>((flags, name) => {
    flags[name] = Boolean(process.env[name]?.trim());
    return flags;
  }, {});

  return NextResponse.json({ success: true, data });
});
