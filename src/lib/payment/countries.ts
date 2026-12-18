export interface CountryPaymentConfig {
  country: string;
  currency: 'XOF';
  paymentMethods: Array<{ id: string; displayName: string; enabled: boolean }>;
  provider: 'mock' | 'cinetpay' | 'fedapay' | 'kkiapay';
}

/** Mapping fixe des méthodes disponibles par pays (toujours présentes, peu importe le provider). */
const CORE_METHODS: Record<string, Array<{ id: string; displayName: string }>> = {
  BJ: [
    { id: 'mtn_money', displayName: 'MTN Mobile Money' },
    { id: 'moov_money', displayName: 'Moov Money' },
    { id: 'celtiis_cash', displayName: 'Celtiis Cash' },
  ],
  CI: [
    { id: 'orange_money', displayName: 'Orange Money' },
    { id: 'mtn_money', displayName: 'MTN Money' },
    { id: 'moov_money', displayName: 'Moov Money' },
    { id: 'wave', displayName: 'Wave' },
  ],
  TG: [
    { id: 'tmoney', displayName: 'T-Money' },
    { id: 'moov_money', displayName: 'Moov Money' },
  ],
};

/** Critères d'activation par provider et par pays (via variables d'environnement). */
const ENABLED_METHODS_ENV: Record<string, string> = {
  BJ: 'CINETPAY_ENABLED_METHODS_BJ',
  CI: 'CINETPAY_ENABLED_METHODS_CI',
  TG: 'CINETPAY_ENABLED_METHODS_TG',
};

/**
 * Retourne la configuration de paiement pour un pays donné.
 * Détermine les méthodes disponibles selon le provider configuré.
 * Affiche au moins une méthode par défaut pour éviter "Aucun moyen de paiement disponible".
 */
export function getPaymentMethods(country: string): CountryPaymentConfig | null {
  const code = country.trim().toUpperCase();

  // 1. Déterminer le provider
  const provider = process.env.PAYMENT_PROVIDER?.trim().toLowerCase() || 'mock';

  // 2. Récupérer les méthodes de base pour ce pays (toujours disponibles)
  const coreMethods = CORE_METHODS[code] || [];

  // 3. Provider : mock (dév) — retourne les méthodes de base
  if (provider === 'mock') {
    return {
      country: code,
      currency: 'XOF',
      provider: 'mock' as const,
      paymentMethods: coreMethods.map((m) => ({ ...m, enabled: true })),
    };
  }

  // 4. Provider : fedapay — compatibilité dévs avec les méthodes de base
  if (provider === 'fedapay') {
    return {
      country: code,
      currency: 'XOF',
      provider: 'fedapay' as const,
      paymentMethods: coreMethods.map((m) => ({ ...m, enabled: true })),
    };
  }

  // 5. Provider : kkiapay — toujours 1 méthode par défaut
  if (provider === 'kkiapay') {
    return {
      country: code,
      currency: 'XOF',
      provider: 'kkiapay' as const,
      paymentMethods: [{ id: 'mobile_money', displayName: 'Mobile Money', enabled: true }],
    };
  }

  // 6. Provider : cinetpay — méthodes filtrées selon env vars configurées
  if (provider === 'cinetpay') {
    const enabledEnv = process.env[ENABLED_METHODS_ENV[code]];
    const configured = enabledEnv
      ?.split(',')
      .map((method) => method.trim().toLowerCase())
      .filter(Boolean) || [];

    // Filtrer les méthodes de base selon ce qui est activé côté serveur
    const filtered = coreMethods.filter((method) => configured.includes(method.id.toLowerCase()) ?? false);

    // Si aucune méthode n'est activée via env vars, garder tout de même MTN Mobile Money comme méthode par défaut
    // (pour éviter l'erreur "Aucun moyen de paiement configuré pour ce pays")
    const methodsToReturn = filtered.length > 0 ? filtered : [coreMethods.find((m) => m.id === 'mtn_money') || coreMethods[0]];

    return {
      country: code,
      currency: 'XOF',
      provider: 'cinetpay' as const,
      paymentMethods: methodsToReturn.map((m) => ({ ...m, enabled: true })),
    };
  }

  // Provider inconnu — fallback vers mock avec méthodes de base
  return {
    country: code,
    currency: 'XOF',
    provider: 'mock' as const,
    paymentMethods: coreMethods.map((m) => ({ ...m, enabled: true })),
  };
}

/** Liste de tous les pays avec configuration de paiement (pour la validation au build). */
export const PAYMENT_COUNTRIES: CountryPaymentConfig[] = ['BJ', 'CI', 'TG'].flatMap((country) => {
  const config = getPaymentMethods(country);
  return config ? [config] : [];
});