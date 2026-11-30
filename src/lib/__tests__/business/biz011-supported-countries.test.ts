import fs from 'fs';
import path from 'path';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('BIZ-011 — limitation aux marchés BJ/CI/TG', () => {
  it('/api/orders refuse un pays géographique non pris en charge pour le paiement', () => {
    const route = read('src/app/api/orders/route.ts');

    expect(route).toMatch(/if\s*\(\s*!isSupportedPaymentCountry\(data\.country\)\s*\)/);
    expect(route).toContain('Paiement indisponible pour ce pays');
  });

  it('/paiement refuse un pays non supporté au lieu d’appeler le fournisseur', () => {
    const page = read('src/app/paiement/page.tsx');

    expect(page).toContain('Le pays de paiement demandé n’est pas disponible.');
    expect(page).toMatch(/isSupportedPaymentCountry\(requestedCountry\)/);
  });
});
