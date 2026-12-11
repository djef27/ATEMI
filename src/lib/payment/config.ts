/**
 * Payment configuration — environment validation and startup checks.
 *
 * Configuration is loaded lazily so tests and non-payment routes can import
 * payment helpers without requiring provider credentials.
 */

export type PaymentProviderName = 'mock' | 'fedapay' | 'kkiapay' | 'saspay';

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
  apiBaseUrl: string;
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
  if (raw === 'fedapay' || raw === 'kkiapay' || raw === 'saspay') return raw;
  if (isLivePaymentEnvironment() && (!raw || raw === 'mock')) {
    throw new Error(
      '[PAYMENT CONFIG] PAYMENT_PROVIDER doit être configuré avec un prestataire réel en production. ' +
      'Configurez un prestataire de paiement réel.'
    );
  }
  if (raw === 'mock' || !raw) return 'mock';
  throw new Error(
    `[PAYMENT CONFIG] PAYMENT_PROVIDER inconnu: "${raw}". ` +
    `Fournisseurs valides: fedapay, kkiapay, saspay`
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

  // Sandbox settings per provider
  const kkiapaySandboxSetting = process.env.KKIAPAY_SANDBOX?.trim().toLowerCase();

  if (kkiapaySandboxSetting && kkiapaySandboxSetting !== 'true' && kkiapaySandboxSetting !== 'false') {
    throw new Error('[PAYMENT CONFIG] KKIAPAY_SANDBOX doit être défini à true ou false.');
  }

  // SasPay: SASPAY_MODE selects sandbox (default) or live
  const saspayMode = process.env.SASPAY_MODE?.trim().toLowerCase() || 'sandbox';
  if (provider === 'saspay' && saspayMode !== 'sandbox' && saspayMode !== 'live') {
    throw new Error(
      `[PAYMENT CONFIG] SASPAY_MODE inconnu: "${saspayMode}". ` +
      `Valeurs valides: sandbox, live.`
    );
  }

  const sandbox = provider === 'fedapay'
    ? Boolean(process.env.PAYMENT_API_SECRET?.startsWith('sk_test_'))
    : provider === 'kkiapay'
      ? (kkiapaySandboxSetting === 'true' || (!kkiapaySandboxSetting && isPreviewDeployment))
      : provider === 'saspay'
        ? saspayMode !== 'live'
        : false;

  /* ============ SasPay provider-specific validation ============ */
  if (provider === 'saspay') {
    const vercelProduction = process.env.VERCEL_ENV?.trim().toLowerCase() === 'production';
    const liveEnabled = process.env.SASPAY_LIVE_ENABLED?.trim().toLowerCase() === 'true';
    const key = sandbox
      ? process.env.SASPAY_API_KEY_SANDBOX?.trim()
      : process.env.SASPAY_API_KEY_LIVE?.trim();
    const keyVar = sandbox ? 'SASPAY_API_KEY_SANDBOX' : 'SASPAY_API_KEY_LIVE';
    const requiredPrefix = sandbox ? 'sk_test_' : 'sk_live_';

    if (sandbox) {
      if (vercelProduction) {
        throw new Error(
          '[PAYMENT CONFIG] SasPay Sandbox est interdit sur Vercel Production. ' +
          'Configurez SASPAY_MODE=live avec des clés Live, ou retirez Vercel Production.'
        );
      }
      if (!key) {
        throw new Error(
          `[PAYMENT CONFIG] Variable d'environnement manquante: SASPAY_API_KEY_SANDBOX. ` +
          `Configurez-la dans .env.local (développement) ou les variables d'environnement.`
        );
      }
      if (!key.startsWith('sk_test_')) {
        throw new Error(
          `[PAYMENT CONFIG] SASPAY_API_KEY_SANDBOX doit commencer par sk_test_. ` +
          `La clé sandbox ne doit pas utiliser une clé Live.`
        );
      }
    } else {
      // Live mode
      if (!(vercelProduction && liveEnabled)) {
        throw new Error(
          '[PAYMENT CONFIG] SasPay Live est désactivé hors d’un déploiement Vercel Production ' +
          'explicitement activé. Définissez VERCEL_ENV=production et SASPAY_LIVE_ENABLED=true.'
        );
      }
      if (!key) {
        throw new Error(
          `[PAYMENT CONFIG] Variable d'environnement manquante: ${keyVar}.`
        );
      }
      if (!key.startsWith(requiredPrefix)) {
        throw new Error(
          `[PAYMENT CONFIG] ${keyVar} doit commencer par ${requiredPrefix}.`
        );
      }
    }

    // Webhook secret required for SasPay
    if (!process.env.SASPAY_WEBHOOK_SECRET?.trim()) {
      throw new Error(
        '[PAYMENT CONFIG] Variable d\'environnement manquante: SASPAY_WEBHOOK_SECRET.'
      );
    }
  }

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
      : provider === 'saspay'
        ? (sandbox
            ? process.env.SASPAY_API_KEY_SANDBOX || requireEnv('SASPAY_API_KEY_SANDBOX')
            : process.env.SASPAY_API_KEY_LIVE || requireEnv('SASPAY_API_KEY_LIVE'))
        : requireEnv('PAYMENT_API_SECRET');
    const privateKey = provider === 'kkiapay' ? apiSecret : '';
    const secretKey = provider === 'kkiapay' ? requireEnv('KKIAPAY_SECRET_KEY') : '';
    const webhookSecret = provider === 'fedapay'
      ? requireEnv('PAYMENT_WEBHOOK_SECRET')
      : provider === 'saspay'
        ? requireEnv('SASPAY_WEBHOOK_SECRET')
        : '';
    const apiBaseUrl = provider === 'saspay'
      ? (sandbox
          ? 'https://sandbox-api.saspay.me/api/v1'
          : 'https://api.saspay.me/api/v1')
      : '';

    _config = {
      provider, apiKey, apiSecret, privateKey, secretKey, webhookSecret, sandbox, isProduction, isMock,
      apiBaseUrl
    };
  } else {
    // Development/test: allow missing secrets for mock
    const apiKey = provider === 'kkiapay'
      ? process.env.KKIAPAY_PUBLIC_KEY || ''
      : process.env.PAYMENT_API_KEY || '';
    const apiSecret = provider === 'kkiapay'
      ? process.env.KKIAPAY_PRIVATE_KEY || ''
      : provider === 'saspay'
        ? (sandbox
            ? process.env.SASPAY_API_KEY_SANDBOX || ''
            : process.env.SASPAY_API_KEY_LIVE || '')
        : process.env.PAYMENT_API_SECRET || '';
    const privateKey = process.env.KKIAPAY_PRIVATE_KEY || '';
    const secretKey = process.env.KKIAPAY_SECRET_KEY || '';
    const webhookSecret = provider === 'fedapay'
      ? process.env.PAYMENT_WEBHOOK_SECRET || ''
      : provider === 'saspay'
        ? process.env.SASPAY_WEBHOOK_SECRET || ''
        : '';
    const apiBaseUrl = provider === 'saspay'
      ? (sandbox
          ? 'https://sandbox-api.saspay.me/api/v1'
          : 'https://api.saspay.me/api/v1')
      : '';

    _config = {
      provider,
      apiKey,
      apiSecret,
      privateKey,
      secretKey,
      webhookSecret,
      sandbox,
      isProduction,
      isMock,
      apiBaseUrl,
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

/* ============ Historical KKiaPay verification ============ */

export interface KKiaPayVerificationConfig {
  publicKey: string;
  privateKey: string;
  secretKey: string;
  sandbox: boolean;
}

/**
 * Load KKiaPay credentials for verifying historical KKiaPay transactions,
 * independently of the currently active payment provider (e.g. SasPay).
 */
export function getKkiaPayVerificationConfig(): KKiaPayVerificationConfig {
  // KKIAPAY_SANDBOX must be explicitly set to 'true' or 'false'
  const sandboxSetting = process.env.KKIAPAY_SANDBOX?.trim().toLowerCase();
  if (sandboxSetting !== 'true' && sandboxSetting !== 'false') {
    throw new Error(
      '[PAYMENT CONFIG] KKIAPAY_SANDBOX doit être explicitement défini à true ou false. ' +
      'Un environnement explicite est requis pour éviter de deviner quel compte KKiaPay possède la transaction.'
    );
  }
  const sandbox = sandboxSetting === 'true';

  // Required KKiaPay credentials
  const publicKey = requireEnv('KKIAPAY_PUBLIC_KEY');
  const privateKey = requireEnv('KKIAPAY_PRIVATE_KEY');
  const secretKey = requireEnv('KKIAPAY_SECRET_KEY');

  // Sandbox verification in production requires explicit allowance
  const isProductionDeployment =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV?.trim().toLowerCase() === 'production';
  const allowSandboxProduction =
    process.env.KKIAPAY_ALLOW_SANDBOX_PRODUCTION?.trim().toLowerCase() === 'true';

  if (sandbox && isProductionDeployment && !allowSandboxProduction) {
    throw new Error(
      '[PAYMENT CONFIG] Les vérifications KKiaPay Sandbox sont interdites sur ce déploiement en production. ' +
      'Configurez les clés Live, ou définissez KKIAPAY_ALLOW_SANDBOX_PRODUCTION=true après approbation.'
    );
  }

  return { publicKey, privateKey, secretKey, sandbox };
}

/**
 * Reset config cache (for testing only).
 */
export function resetPaymentConfig(): void {
  _config = null;
}
