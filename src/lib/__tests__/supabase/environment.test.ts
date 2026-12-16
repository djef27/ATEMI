import {
  getSupabasePublicConfig,
  getSupabaseServiceRoleKey,
} from '@/lib/supabase/environment';

const environmentNames = [
  'NODE_ENV',
  'VERCEL_ENV',
  'NEXT_PUBLIC_ATEMI_SUPABASE_ENV',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_SUPABASE_SANDBOX_URL',
  'NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY',
  'SUPABASE_SANDBOX_SERVICE_ROLE_KEY',
] as const;

const originalEnvironment = Object.fromEntries(
  environmentNames.map((name) => [name, process.env[name]])
);

function setNodeEnvironment(value: string) {
  const variableName: string = 'NODE_ENV';
  process.env[variableName] = value;
}

describe('Supabase environment isolation', () => {
  beforeEach(() => {
    for (const name of environmentNames) delete process.env[name];
    setNodeEnvironment('test');
    process.env.NEXT_PUBLIC_ATEMI_SUPABASE_ENV = 'sandbox';
  });

  afterAll(() => {
    for (const [name, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('uses only sandbox-specific public credentials in sandbox mode', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      'https://hmjvjepmnvtoabddsxeu.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'production-public-key';
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_URL = 'http://127.0.0.1:54321';
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY = 'local-public-key';

    expect(getSupabasePublicConfig()).toEqual({
      environment: 'sandbox',
      url: 'http://127.0.0.1:54321',
      anonKey: 'local-public-key',
    });
  });

  it('fails closed when sandbox variables are missing instead of using production variables', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      'https://hmjvjepmnvtoabddsxeu.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'production-public-key';

    expect(() => getSupabasePublicConfig()).toThrow(
      'NEXT_PUBLIC_SUPABASE_SANDBOX_URL'
    );
  });

  it('rejects the production project URL in sandbox mode', () => {
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_URL =
      'https://hmjvjepmnvtoabddsxeu.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY = 'local-public-key';

    expect(() => getSupabasePublicConfig()).toThrow(
      'refuses the ATEMI production Supabase project'
    );
  });

  it('requires an explicit production marker and the production project ref', () => {
    setNodeEnvironment('production');
    process.env.NEXT_PUBLIC_ATEMI_SUPABASE_ENV = 'production';
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      'https://hmjvjepmnvtoabddsxeu.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'production-public-key';

    expect(getSupabasePublicConfig().environment).toBe('production');
  });

  it('rejects production URLs that only spoof the project reference', () => {
    setNodeEnvironment('production');
    process.env.NEXT_PUBLIC_ATEMI_SUPABASE_ENV = 'production';
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      'https://hmjvjepmnvtoabddsxeu.evil.example';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'production-public-key';

    expect(() => getSupabasePublicConfig()).toThrow(
      'configured ATEMI production Supabase project'
    );
  });

  it('refuses production builds without an explicit environment marker', () => {
    setNodeEnvironment('production');
    delete process.env.NEXT_PUBLIC_ATEMI_SUPABASE_ENV;
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_URL = 'http://127.0.0.1:54321';
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY = 'local-public-key';

    expect(() => getSupabasePublicConfig()).toThrow(
      'must be explicitly set for production builds'
    );
  });

  it('refuses sandbox configuration on a Vercel production deployment', () => {
    setNodeEnvironment('production');
    process.env.VERCEL_ENV = 'production';
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_URL = 'http://127.0.0.1:54321';
    process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY = 'local-public-key';

    expect(() => getSupabasePublicConfig()).toThrow(
      'not allowed on Vercel Production'
    );
  });

  it('selects the service-role key from the same environment as the public config', () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'production-service-role-key';
    process.env.SUPABASE_SANDBOX_SERVICE_ROLE_KEY = 'local-service-role-key';

    expect(getSupabaseServiceRoleKey('sandbox')).toBe('local-service-role-key');
  });
});
