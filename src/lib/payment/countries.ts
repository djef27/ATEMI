import { normalizeFedaPayPhone } from '@/lib/payment/providers/fedapay-api';

export interface CountryPaymentConfig {
  country: string;
  currency: 'XOF';
  paymentMethods: Array<{ id: string; displayName: string; enabled: boolean }>;
  provider: 'mock' | 'fedapay' | 'kkiapay' | 'saspay';
}

export const SUPPORTED_PAYMENT_COUNTRIES = ['BJ', 'CI', 'TG'] as const;
export type SupportedPaymentCountry = (typeof SUPPORTED_PAYMENT_COUNTRIES)[number];

const PAYMENT_CALLING_CODES: Record<SupportedPaymentCountry, string> = {
  BJ: '229',
  CI: '225',
  TG: '228',
};

export function isSupportedPaymentCountry(
  country: string | null | undefined
): country is SupportedPaymentCountry {
  if (!country) return false;
  const code = country.trim().toUpperCase();
  return (SUPPORTED_PAYMENT_COUNTRIES as readonly string[]).includes(code);
}

/** Détecte le pays de paiement à partir de l'indicatif international. */
export function getPaymentPhoneCountryCode(
  phone: string
): SupportedPaymentCountry | null {
  const digits = phone.replace(/\D/g, '');
  for (const country of SUPPORTED_PAYMENT_COUNTRIES) {
    if (digits.startsWith(PAYMENT_CALLING_CODES[country])) return country;
  }
  return null;
}

/**
 * Résout le pays du téléphone et le numéro national validé par le même
 * normaliseur que FedaPay. Quand un pays est fourni, un indicatif étranger est
 * refusé : l'indicatif suit le pays, pas l'inverse.
 */
export function resolvePaymentPhoneCountry(
  phone: string,
  country?: string | null
): { country: SupportedPaymentCountry; nationalNumber: string } | null {
  const digits = phone.replace(/\D/g, '');
  const explicitCountry = country?.trim().toUpperCase();
  if (explicitCountry && !isSupportedPaymentCountry(explicitCountry)) return null;

  const detectedCountry = getPaymentPhoneCountryCode(digits);
  if (explicitCountry && isSupportedPaymentCountry(explicitCountry)) {
    if (detectedCountry && detectedCountry !== explicitCountry) return null;
    // Un numéro international avec un indicatif supporté est normalisé par
    // l'indicatif détecté ; un numéro national est normalisé avec le pays fourni.
    const targetCountry = detectedCountry || explicitCountry;
    const nationalNumber = normalizeFedaPayPhone(digits, targetCountry);
    return nationalNumber ? { country: targetCountry, nationalNumber } : null;
  }

  if (!detectedCountry) return null;
  const nationalNumber = normalizeFedaPayPhone(digits, detectedCountry);
  return nationalNumber ? { country: detectedCountry, nationalNumber } : null;
}

export function getPaymentMethods(country: string): CountryPaymentConfig | null {
  const code = country.trim().toUpperCase();
  if (!isSupportedPaymentCountry(code)) return null;

  const provider = process.env.PAYMENT_PROVIDER?.trim().toLowerCase() || 'mock';
  if (provider === 'kkiapay') {
    return {
      country: code,
      currency: 'XOF',
      provider: 'kkiapay',
      paymentMethods: [{
        id: 'mobile_money',
        displayName: 'Paiement via KKiaPay',
        enabled: true,
      }],
    };
  }

  if (provider === 'fedapay') {
    return {
      country: code,
      currency: 'XOF',
      provider: 'fedapay',
      paymentMethods: [{
        id: 'mobile_money',
        displayName: 'Paiement via FedaPay',
        enabled: true,
      }],
    };
  }

  if (provider === 'saspay') {
    // The SasPay adapter currently creates hosted checkouts for Benin only.
    // Do not expose it for unsupported countries in checkout.
    if (code !== 'BJ') return null;
    return {
      country: code,
      currency: 'XOF',
      provider: 'saspay',
      paymentMethods: [{
        id: 'mobile_money',
        displayName: 'Paiement via SasPay',
        enabled: true,
      }],
    };
  }

  if (provider === 'mock' && process.env.NODE_ENV !== 'production') {
    return {
      country: code,
      currency: 'XOF',
      provider: 'mock',
      paymentMethods: [{ id: 'mobile_money', displayName: 'Mobile Money', enabled: true }],
    };
  }

  return null;
}

export const PAYMENT_COUNTRIES: CountryPaymentConfig[] = ['BJ', 'CI', 'TG'].flatMap((country) => {
  const config = getPaymentMethods(country);
  return config ? [config] : [];
});
