/** @jest-environment node */

import { createHmac } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { FedaPayPaymentProvider } from '@/lib/payment/providers/fedapay';

/** PAY-013: FedaPay webhook timestamps must be within 300s in BOTH directions. */
describe('PAY-013 — symmetric FedaPay webhook timestamp tolerance', () => {
  const fixtureSecret = 'whsec_ci_fixture';
  const nowMs = 1_800_000_000_000;
  const payload = JSON.stringify({
    id: 'evt-signature',
    name: 'transaction.approved',
    entity: { id: 42, amount: 5000, status: 'approved' },
  });
  const provider = new FedaPayPaymentProvider({
    apiKey: '',
    apiSecret: 'sk_test_ci_fixture',
    webhookSecret: fixtureSecret,
  });

  function signedHeader(offsetSeconds: number, signedPayload = payload): string {
    const timestamp = Math.floor(nowMs / 1000) + offsetSeconds;
    const signature = createHmac('sha256', fixtureSecret)
      .update(`${timestamp}.${signedPayload}`)
      .digest('hex');
    return `t=${timestamp},s=${signature}`;
  }

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(nowMs);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('accepts a future timestamp inside the tolerance window', async () => {
    const result = await provider.verifyWebhook(payload, signedHeader(120), null);
    expect(result).toMatchObject({ valid: true });
  });

  it('rejects a future timestamp outside the tolerance window', async () => {
    const result = await provider.verifyWebhook(payload, signedHeader(3600), null);
    expect(result).toMatchObject({ valid: false });
  });

  it('rejects a past timestamp outside the tolerance window', async () => {
    const result = await provider.verifyWebhook(payload, signedHeader(-3600), null);
    expect(result).toMatchObject({ valid: false });
  });

  it('rejects a signature computed over a different raw body', async () => {
    const tampered = payload.replace('5000', '9000');
    const result = await provider.verifyWebhook(tampered, signedHeader(0), null);
    expect(result).toMatchObject({ valid: false });
  });

  it('keeps raw-body HMAC verification with a constant-time comparison', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/lib/payment/providers/fedapay.ts'),
      'utf-8'
    );
    const webhookRoute = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/payment/webhook/route.ts'),
      'utf-8'
    );

    expect(source).toContain('Math.abs(');
    expect(source).toContain('timingSafeEqual');
    expect(source).toContain('createHmac');
    expect(webhookRoute).toContain('request.text()');
  });
});
