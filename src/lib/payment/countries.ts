export interface CountryPaymentConfig {
  country: string;
  currency: 'XOF';
  paymentMethods: Array<{ id: string; displayName: string; enabled: boolean }>;
  provider: 'mock' | 'fedapay' | 'kkiapay';
}

export function getPaymentMethods(country: string): CountryPaymentConfig | null {
  const code = country.trim().toUpperCase();
  if (!['BJ', 'CI', 'TG'].includes(code)) return null;

  const provider = process.env.PAYMENT_PROVIDER?.trim().toLowerCase() || 'mock';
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
