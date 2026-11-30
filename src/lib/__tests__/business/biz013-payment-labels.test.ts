import fs from 'fs';
import path from 'path';
import { orderConfirmationEmail, paymentConfirmationEmail } from '@/lib/email';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

const orderData = {
  orderNumber: 'ATM-TEST',
  customerName: 'Client Test',
  items: [{ name: 'Sac', quantity: 1, price: 12000 }],
  deposit: 12000,
  remaining: 0,
  deliveryFee: 0,
  total: 12000,
  trackingToken: 'token-test',
};

describe('BIZ-013 — libellés avant paiement', () => {
  it('l’email de création annonce une commande enregistrée et un montant à payer', () => {
    const confirmation = orderConfirmationEmail(orderData);

    expect(confirmation.subject).toContain('enregistrée');
    expect(confirmation.subject).not.toContain('confirmée');
    expect(confirmation.html).toContain('Commande enregistrée');
    expect(confirmation.html).toContain('Montant à payer');
    expect(confirmation.html).not.toContain('Montant total payé');
  });

  it('l’email de paiement confirmé conserve le libellé payé', () => {
    const paid = paymentConfirmationEmail({
      orderNumber: 'ATM-TEST',
      customerName: 'Client Test',
      receiptNumber: 'REC-TEST',
      items: orderData.items,
      depositPaid: 12000,
      transactionReference: 'TX-TEST',
      trackingToken: 'token-test',
    });

    expect(paid.html).toContain('Montant payé intégralement');
    expect(paid.html).toContain('PAYÉ');
  });

  it('/suivi affiche « Montant à payer » tant que la commande est pending_payment', () => {
    const page = read('src/app/suivi/page.tsx');

    expect(page).toContain("status === 'pending_payment'");
    expect(page).toContain('Montant à payer');
    expect(page).not.toMatch(/>Montant payé</);
  });
});
