/**
 * Payment configuration — environment validation and startup checks.
 *
 * Configuration is loaded lazily so tests and non-payment routes can import
 * payment helpers without requiring provider credentials.
 */

export type PaymentProviderName = 'mock' | 'fedapay' | 'kkiapay';

export interface PaymentConfig {
  provider: PaymentProviderName;
  apiKey: string;
  apiSecret: string;
  privateKey: string;
  secretKey: string;
  webhookSecret: string;
  sandbox: boolean;
  isProduction: boolean;
  isMock: boolean;
}

function requireEnv(name: string, fallback?: string): string {
  const value = process.env[name] || fallback;
  if (!value) {
    throw new Error(
      `[PAYMENT CONFIG] Variable d'environnement manquante: ${name}. ` +
      `Configurez-la dans .env.local (développement) ou les variables d'environnement (production).`
    );
  }
  return value;
}

/**
 * A deployment is live when either the Node runtime or the hosting platform
 * declares production. Serverless platforms can keep NODE_ENV=test while
 * running production traffic, so checking NODE_ENV alone is not sufficient.
 */
export function isLivePaymentEnvironment(): boolean {
  return process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV?.trim().toLowerCase() === 'production';
}

function getProviderName(): PaymentProviderName {
  const raw = process.env.PAYMENT_PROVIDER?.toLowerCase().trim();
  if (raw === 'fedapay' || raw === 'kkiapay') return raw;
  if (isLivePaymentEnvironment() && (!raw || raw === 'mock')) {
    throw new Error(
      '[PAYMENT CONFIG] PAYMENT_PROVIDER doit être configuré avec un prestataire réel en production. ' +
      'Configurez un prestataire de paiement réel.'
    );
  }
  if (raw === 'mock' || !raw) return 'mock';
  throw new Error(
    `[PAYMENT CONFIG] PAYMENT_PROVIDER inconnu: "${raw}". ` +
    `Fournisseurs valides: fedapay, kkiapay`
  );
}

/**
 * Get payment configuration. Lazy-loaded to avoid throwing at module import
 * time in test environments.
 */
let _config: PaymentConfig | null = null;

export function getPaymentConfig(): PaymentConfig {
  if (_config) return _config;

  const isProduction = process.env.NODE_ENV === 'production';
  const vercelEnvironment = process.env.VERCEL_ENV?.trim().toLowerCase();
  const isProductionDeployment = isProduction && vercelEnvironment === 'production';
  const provider = getProviderName();
  const isMock = provider === 'mock';
  const isPreviewDeployment =
    process.env.VERCEL_ENV === 'preview' ||
    process.env.CONTEXT === 'deploy-preview' ||
    process.env.CONTEXT === 'branch-deploy';
  const sandboxSetting = process.env.KKIAPAY_SANDBOX?.trim().toLowerCase();
  if (sandboxSetting && sandboxSetting !== 'true' && sandboxSetting !== 'false') {
    throw new Error('[PAYMENT CONFIG] KKIAPAY_SANDBOX doit être défini à true ou false.');
  }
  const sandbox = provider === 'fedapay'
    ? Boolean(process.env.PAYMENT_API_SECRET?.startsWith('sk_test_'))
    : provider === 'kkiapay' &&
      (sandboxSetting === 'true' || (!sandboxSetting && isPreviewDeployment));

  if (isLivePaymentEnvironment() && provider === 'fedapay' && sandbox) {
    throw new Error(
      '[PAYMENT CONFIG] Les clés sandbox FedaPay ne peuvent pas être utilisées en production. ' +
      'Configurez des clés live et désactivez tout environnement de test.'
    );
  }

  // In production, all secrets are required for real providers
  if (isProduction && !isMock) {
    const sandboxProductionAllowed =
      process.env.KKIAPAY_ALLOW_SANDBOX_PRODUCTION?.trim().toLowerCase() === 'true';
    if (
      provider === 'kkiapay' &&
      sandbox &&
      !sandboxProductionAllowed &&
      !isPreviewDeployment
    ) {
      throw new Error(
        '[PAYMENT CONFIG] Les clés KKiaPay Sandbox ne peuvent pas être utilisées en production. ' +
        'Configurez les clés Live et définissez KKIAPAY_SANDBOX=false.'
      );
    }

    const apiKey = provider === 'kkiapay'
      ? requireEnv('KKIAPAY_PUBLIC_KEY')
      : process.env.PAYMENT_API_KEY || '';
    const apiSecret = provider === 'kkiapay'
      ? requireEnv('KKIAPAY_PRIVATE_KEY')
      : requireEnv('PAYMENT_API_SECRET');
    const privateKey = provider === 'kkiapay' ? apiSecret : '';
    const secretKey = provider === 'kkiapay' ? requireEnv('KKIAPAY_SECRET_KEY') : '';
    const webhookSecret = provider === 'fedapay'
      ? requireEnv('PAYMENT_WEBHOOK_SECRET')
      : '';

    _config = { provider, apiKey, apiSecret, privateKey, secretKey, webhookSecret, sandbox, isProduction, isMock };
  } else {
    // Development/test: allow missing secrets for mock
    _config = {
      provider,
      apiKey: provider === 'kkiapay'
        ? process.env.KKIAPAY_PUBLIC_KEY || ''
        : process.env.PAYMENT_API_KEY || '',
      apiSecret: provider === 'kkiapay'
        ? process.env.KKIAPAY_PRIVATE_KEY || ''
        : process.env.PAYMENT_API_SECRET || '',
      privateKey: process.env.KKIAPAY_PRIVATE_KEY || '',
      secretKey: process.env.KKIAPAY_SECRET_KEY || '',
      webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || '',
      sandbox,
      isProduction,
      isMock,
    };
  }

  if (provider === 'fedapay') {
    const liveSetting = process.env.PAYMENT_FEDAPAY_LIVE_ENABLED?.trim().toLowerCase();
    if (liveSetting && liveSetting !== 'true' && liveSetting !== 'false') {
      throw new Error('[PAYMENT CONFIG] PAYMENT_FEDAPAY_LIVE_ENABLED doit être true ou false.');
    }
    const fedapayLiveEnabled = liveSetting === 'true';
    if (
      _config.apiSecret.startsWith('sk_live_') &&
      (!fedapayLiveEnabled || !isProductionDeployment)
    ) {
      throw new Error(
        '[PAYMENT CONFIG] Les paiements FedaPay live sont désactivés hors de Vercel Production ' +
        'et nécessitent PAYMENT_FEDAPAY_LIVE_ENABLED=true après approbation du compte marchand.'
      );
    }
    if (fedapayLiveEnabled && !_config.apiSecret.startsWith('sk_live_')) {
      throw new Error(
        '[PAYMENT CONFIG] PAYMENT_FEDAPAY_LIVE_ENABLED=true nécessite une clé secrète FedaPay live.'
      );
    }
  }

  return _config;
}

/**
 * Validate that SUPABASE_SERVICE_ROLE_KEY is not a placeholder.
 * Call this in production API routes that use the admin client.
 */
export function validateServiceRoleKey(): void {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      '[PAYMENT CONFIG] SUPABASE_SERVICE_ROLE_KEY manquante. ' +
      'Les opérations serveur critiques ne peuvent pas fonctionner.'
    );
  }

  // Check for common placeholders
  const placeholders = [
    'your_service_role_key_here',
    'placeholder',
    'REPLACE_ME',
    'xxx',
  ];

  const lowerKey = key.toLowerCase();
  for (const placeholder of placeholders) {
    if (lowerKey.includes(placeholder)) {
      throw new Error(
        `[PAYMENT CONFIG] SUPABASE_SERVICE_ROLE_KEY contient un placeholder: "${placeholder}". ` +
        `Remplacez-la par la vraie clé de votre projet Supabase.`
      );
    }
  }
}

/**
 * Reset config cache (for testing only).
 */
export function resetPaymentConfig(): void {
  _config = null;
}
