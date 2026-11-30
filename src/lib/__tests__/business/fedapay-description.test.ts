import fs from 'fs';
import path from 'path';

const routeSource = fs.readFileSync(
  path.join(process.cwd(), 'src/app/api/payment/initiate/route.ts'),
  'utf-8'
);

describe('BIZ-015 — description FedaPay en paiement intégral', () => {
  it('n’annonce plus un acompte dans la description de la transaction', () => {
    expect(routeSource).not.toContain('Acompte commande');
  });

  it('utilise une description de paiement intégral avec le numéro de commande', () => {
    expect(routeSource).toContain('Paiement intégral commande ${order.order_number}');
  });
});
