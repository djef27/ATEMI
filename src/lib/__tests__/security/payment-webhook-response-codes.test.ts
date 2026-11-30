import * as fs from 'fs';
import * as path from 'path';

/**
 * API-003: a 2xx webhook response must mean "this event is definitively
 * handled or intentionally ignored". Recoverable inconsistencies must stay
 * retryable and must never be cached as a successful idempotent response.
 */
describe('API-003 — FedaPay webhook response semantics', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'src/app/api/payment/webhook/route.ts'),
    'utf-8'
  );
  // Normalize typographic apostrophes used in French UI messages.
  const route = source.replace(/[’]/g, "'").replace(/\\'/g, "'");

  const recoverableErrors = [
    "ID de transaction manquant dans l'événement",
    'Transaction non associée au paiement attendu',
    'Métadonnées de transaction incohérentes',
    "Montant manquant dans l'événement du fournisseur",
    'Montant divergent entre fournisseur et système',
    "Devise manquante ou inconnue dans l'événement du fournisseur",
    'Devise divergente entre fournisseur et système',
  ];

  it.each(recoverableErrors)('does not acknowledge or cache recoverable error: %s', (message) => {
    const index = route.indexOf(message);
    expect(index).toBeGreaterThan(-1);
    const block = route.slice(index, index + 600);

    expect(block).not.toContain('storeIdempotencyResponse');
    expect(block).toMatch(/status: (400|409|422|500|503)/);
  });

  it('still caches successful and intentionally ignored events with 200', () => {
    const ignoredIndex = route.indexOf('Événement non géré');
    expect(ignoredIndex).toBeGreaterThan(-1);
    expect(route.slice(ignoredIndex, ignoredIndex + 300)).toContain('storeResponse(200, response)');
    expect(route.slice(ignoredIndex, ignoredIndex + 300)).toContain('200');
    expect(route).toContain('await storeResponse(200, response);');
  });
});
