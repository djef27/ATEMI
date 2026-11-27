import * as fs from 'fs';
import * as path from 'path';

/**
 * Contract tests for the payment webhook route.
 *
 * Focus: only signed, supported FedaPay events may reach the payment state
 * transition, and amount/currency must match the stored payment.
 */
describe('Webhook — supported payment actions', () => {
  const route = fs.readFileSync(
    path.join(process.cwd(), 'src/app/api/payment/webhook/route.ts'),
    'utf-8'
  );

  it('verifies the provider signature before parsing or acting on an event', () => {
    const verification = route.indexOf('provider.verifyWebhook(body, signature, null)');
    const parsing = route.indexOf('parseEvent(body, config.provider)');
    const stateSwitch = route.indexOf("if (action === 'payment_confirmed') {");
    expect(verification).toBeGreaterThan(-1);
    expect(parsing).toBeGreaterThan(verification);
    expect(stateSwitch).toBeGreaterThan(-1);
    expect(stateSwitch).toBeGreaterThan(parsing);
  });

  it('refuses refund transitions without a provider-verified API result', () => {
    expect(route).toContain('Remboursement FedaPay à rapprocher manuellement');
    // The automated paid -> refunded write must be gone
    expect(route).not.toContain("update({ status: 'refunded'");
  });

  it('still handles failure paths and keeps the deprecated actions visible', () => {
    expect(route).toContain('payment_failed');
    expect(route).toContain('payment_refunded');
  });

  it('still verifies amount and currency from the provider', () => {
    expect(route).toContain('providerAmount');
    expect(route).toContain('providerCurrency');
    expect(route).toContain('if (!providerCurrency)');
    expect(route).toContain('if (providerCurrency !== payment.currency)');
    expect(route).toContain('payment.amount');
    expect(route).toContain('Devise divergente');
  });

  it('retrieves FedaPay transaction details before confirming an event', () => {
    const providerLookup = route.indexOf('getFedaPayTransaction(');
    const providerStatusCheck = route.indexOf("providerStatus === 'approved'");
    const stateTransition = route.indexOf("if (action === 'payment_confirmed') {");
    expect(providerLookup).toBeGreaterThan(-1);
    expect(providerStatusCheck).toBeGreaterThan(providerLookup);
    expect(stateTransition).toBeGreaterThan(providerStatusCheck);
    expect(route).toContain('verifiedTransaction.amount');
    expect(route).toContain('verifiedTransaction.reference');
  });

  it('reads the raw body and rate-limits webhook traffic', () => {
    expect(route).toContain("request.text()");
    expect(route).toContain('RATE_LIMIT_CONFIGS.paymentWebhook');
  });

  it('lets FedaPay retry when payment state is not ready or confirmation fails', () => {
    expect(route).toContain('[WEBHOOK_PAYMENT_NOT_READY]');
    expect(route).toContain('[WEBHOOK_CONFIRMATION_FAILED]');
    expect(route).toContain("status: 503");
    expect(route).toContain('[WEBHOOK_IDEMPOTENCY_CHECK_FAILED]');
  });

  it('dispatches post-payment actions only for the winning state transition', () => {
    expect(route).toContain('rpcData?.already_processed !== true');
  });
});