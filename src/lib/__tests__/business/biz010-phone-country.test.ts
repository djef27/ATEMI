import fs from 'fs';
import path from 'path';
import {
  isSupportedPaymentCountry,
  resolvePaymentPhoneCountry,
} from '@/lib/payment/countries';
import {
  AFRICAN_COUNTRIES,
  formatPhoneForDisplay,
  getFullPhoneNumber,
  parsePhoneNumber,
} from '@/components/PhoneInput';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('BIZ-010 — indicatif et longueur nationale du téléphone', () => {
  it('accepte les indicatifs BJ/CI/TG avec la longueur validée par normalizeFedaPayPhone', () => {
    expect(resolvePaymentPhoneCountry('+229 01 23 45 67 89', 'BJ')).toEqual({
      country: 'BJ',
      nationalNumber: '23456789',
    });
    expect(resolvePaymentPhoneCountry('+225 05 12 34 56 78', 'CI')).toEqual({
      country: 'CI',
      nationalNumber: '0512345678',
    });
    expect(resolvePaymentPhoneCountry('+228 90 12 34 56', 'TG')).toEqual({
      country: 'TG',
      nationalNumber: '90123456',
    });
  });

  it('refuse un indicatif non supporté, une longueur invalide et un pays incohérent', () => {
    expect(isSupportedPaymentCountry('BJ')).toBe(true);
    expect(isSupportedPaymentCountry('NG')).toBe(false);
    expect(resolvePaymentPhoneCountry('+234 801 234 5678', 'BJ')).toBeNull();
    expect(resolvePaymentPhoneCountry('+229 1234', 'BJ')).toBeNull();
    expect(resolvePaymentPhoneCountry('+225 05 12 34 56 78', 'BJ')).toBeNull();
    expect(resolvePaymentPhoneCountry('12345678')).toBeNull();
  });

  it('déduit le pays du téléphone quand aucun pays n’est fourni', () => {
    expect(resolvePaymentPhoneCountry('+228 90 12 34 56')?.country).toBe('TG');
    expect(resolvePaymentPhoneCountry('+229 01 23 45 67 89')?.country).toBe('BJ');
  });

  it('ne casse pas les helpers existants de PhoneInput', () => {
    const bj = AFRICAN_COUNTRIES.find((country) => country.code === 'BJ')!;
    expect(parsePhoneNumber('+229 01 23 45 67 89')).toBe('2290123456789');
    expect(formatPhoneForDisplay('01234567', bj)).toBe('01 23 45 67');
    expect(getFullPhoneNumber('01234567', bj)).toBe('+229 01 23 45 67');
    expect(AFRICAN_COUNTRIES.map((country) => country.code)).toEqual([
      'BJ', 'CI', 'TG', 'SN', 'GH', 'NG',
    ]);
  });

  it('/api/orders valide le téléphone et stocke le pays sur le paiement (colonne existante)', () => {
    const route = read('src/app/api/orders/route.ts');
    expect(route).toContain('resolvePaymentPhoneCountry');
    expect(route).toContain(".from('payments')");
    expect(route).toMatch(/\.update\(\{\s*country:/);
    // orders.country n'existe pas encore : aucun écrit de code dessus.
    expect(route).not.toMatch(/\.from\('orders'\)\s*\.update\(\{[^}]*country:/);
  });

  it('/paiement utilise le pays supporté comme pays de paiement par défaut', () => {
    const page = read('src/app/paiement/page.tsx');
    expect(page).toContain('isSupportedPaymentCountry');
    expect(page).toMatch(/country\s*=\s*isSupportedPaymentCountry/);
  });
});
