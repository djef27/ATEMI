export type SupabaseEnvironment = 'sandbox' | 'production';

export interface SupabasePublicConfig {
  environment: SupabaseEnvironment;
  url: string;
  anonKey: string;
}

const PRODUCTION_PROJECT_REF = 'hmjvjepmnvtoabddsxeu';

function resolveSupabaseEnvironment(): SupabaseEnvironment {
  const configured = process.env.NEXT_PUBLIC_ATEMI_SUPABASE_ENV?.trim().toLowerCase();
  if (configured && configured !== 'sandbox' && configured !== 'production') {
    throw new Error('NEXT_PUBLIC_ATEMI_SUPABASE_ENV must be sandbox or production.');
  }

  if (!configured && process.env.NODE_ENV === 'production') {
    throw new Error('NEXT_PUBLIC_ATEMI_SUPABASE_ENV must be explicitly set for production builds.');
  }

  const environment: SupabaseEnvironment = configured === 'production'
    ? 'production'
    : 'sandbox';
  const vercelEnvironment = process.env.VERCEL_ENV?.trim().toLowerCase();

  if (environment === 'production' && process.env.NODE_ENV !== 'production') {
    throw new Error('Supabase production configuration is only allowed in production runtime.');
  }
  if (environment === 'production' && vercelEnvironment && vercelEnvironment !== 'production') {
    throw new Error('Supabase production configuration is not allowed on a Vercel preview deployment.');
  }
  if (environment === 'sandbox' && vercelEnvironment === 'production') {
    throw new Error('Supabase Sandbox configuration is not allowed on Vercel Production.');
  }

  return environment;
}

function validateSupabaseUrl(url: string, environment: SupabaseEnvironment): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('The configured Supabase URL is invalid.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('The configured Supabase URL must use HTTP or HTTPS.');
  }

  const isProductionProject = parsed.hostname === `${PRODUCTION_PROJECT_REF}.supabase.co`;
  if (environment === 'sandbox' && isProductionProject) {
    throw new Error('Sandbox runtime refuses the ATEMI production Supabase project.');
  }
  if (environment === 'production' && !isProductionProject) {
    throw new Error('Production runtime must use the configured ATEMI production Supabase project.');
  }
  if (environment === 'production' && parsed.protocol !== 'https:') {
    throw new Error('Production Supabase configuration must use HTTPS.');
  }
}

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const environment = resolveSupabaseEnvironment();
  const url = environment === 'sandbox'
    ? process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_URL?.trim()
    : process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = environment === 'sandbox'
    ? process.env.NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY?.trim()
    : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    const variables = environment === 'sandbox'
      ? 'NEXT_PUBLIC_SUPABASE_SANDBOX_URL and NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY'
      : 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY';
    throw new Error(`Supabase ${environment} configuration is incomplete. Set ${variables}.`);
  }

  validateSupabaseUrl(url, environment);
  return { environment, url, anonKey };
}

export function getSupabaseServiceRoleKey(environment: SupabaseEnvironment): string {
  const key = environment === 'sandbox'
    ? process.env.SUPABASE_SANDBOX_SERVICE_ROLE_KEY?.trim()
    : process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!key) {
    const variable = environment === 'sandbox'
      ? 'SUPABASE_SANDBOX_SERVICE_ROLE_KEY'
      : 'SUPABASE_SERVICE_ROLE_KEY';
    throw new Error(`Supabase ${environment} admin configuration is incomplete. Set ${variable}.`);
  }

  return key;
}
