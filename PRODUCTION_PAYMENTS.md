# Production payment setup

## Additional read-only DNS and migration status — 2026-10-13

The domain delegation currently lists four NS1 (`p01.nsone.net`) and four
Squarespace nameservers. The apex resolves to Squarespace, while the MX records
for Proton Mail remain present at priorities 10 and 20. No DNS records were
changed. The existing Vercel project is not visible to the authenticated CLI
account, so the project's exact A/CNAME targets cannot be confirmed; do not
apply generic Vercel DNS values or change nameservers.

The last successful remote migration inventory ends at
`20261009190000`; refreshing it later failed on temporary PostgreSQL-role
authentication. `20261011120000_restrict_order_email_recovery.sql` remains
pending, and the local-only additive migration
`20261013100000_scope_orders_vendor_read_to_authenticated.sql` is also pending.
Neither was applied remotely. Supabase lists no backup and PITR is disabled;
no restorable backup or restore test is confirmed.

## Overview

This document describes how to configure Atémi for real payment processing in production.

## Architecture

```
Client → Checkout → POST /api/orders → Order created (pending_payment)
                                            ↓
                                    Payment initiation
                                            ↓
                                    Client pays via provider
                                            ↓
                                    Provider notification/callback
                                            ↓
                            Verify with provider API or server SDK
                                            ↓
                                    Amount + currency verification
                                            ↓
                                    confirm_deposit_payment (SQL)
                                            ↓
                                    Order → confirmed
                                            ↓
                                    Receipt generated
                                            ↓
                                    Notifications sent
```

## Environment Variables

### Required (all environments)

| Variable | Description | Example |
|----------|-------------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | `https://xxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | `sb_publishable_xxx` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | `eyJhbG...` |
| `NEXT_PUBLIC_APP_URL` | Application URL | `https://atemi.bj` |
| `NEXT_PUBLIC_APP_NAME` | Application name | `Atémi` |
| `NEXT_PUBLIC_ADMIN_WHATSAPP` | Admin WhatsApp number | `+229XXXXXXXX` |

### Payment Provider

| Variable | Description | Values |
|----------|-------------|--------|
| `PAYMENT_PROVIDER` | Payment provider | `mock` (development), `fedapay` (primary); `kkiapay` retained for legacy |
| `PAYMENT_API_KEY` | Provider public key (optional for FedaPay hosted checkout) | From provider dashboard |
| `PAYMENT_API_SECRET` | Provider secret key | From provider dashboard |
| `PAYMENT_WEBHOOK_SECRET` | Webhook signing secret (required for FedaPay; KKiaPay is verified server-side) | From provider dashboard |
| `PAYMENT_FEDAPAY_LIVE_ENABLED` | Explicit opt-in for FedaPay live keys; keep `false` until merchant approval | `false` / `true` |
| `KKIAPAY_PUBLIC_KEY` | Public key for the KKiaPay widget | From KKiaPay Developers > API Keys |
| `KKIAPAY_PRIVATE_KEY` | Private key for server-side verification | From KKiaPay Developers > API Keys |
| `KKIAPAY_SECRET_KEY` | Secret key for server-side verification | From KKiaPay Developers > API Keys |
| `KKIAPAY_SANDBOX` | `true` for Sandbox credentials, `false` for Live credentials | `true` / `false` |

### Rate Limiting (Upstash Redis)

| Variable | Description |
|----------|-------------|
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |

### WhatsApp Notifications

| Variable | Description | Values |
|----------|-------------|--------|
| `WHATSAPP_PROVIDER` | WhatsApp provider | `mock`, `twilio`, `whatsapp_cloud_api` |
| `WHATSAPP_API_URL` | WhatsApp API URL | From provider |
| `WHATSAPP_API_TOKEN` | WhatsApp API token | From provider |

## Development Setup

```bash
# .env.local
PAYMENT_PROVIDER=mock
WHATSAPP_PROVIDER=mock
# Upstash not required (in-memory fallback)
```

- Mock mode has an explicit local-only simulation button
- No real transactions
- In-memory rate limiting
- Console logs for WhatsApp messages

## Production Setup

### 1. FedaPay (primary provider)

1. Keep the application in `PAYMENT_PROVIDER=fedapay` with a FedaPay test
   secret key while the merchant account is under review. Test keys route to
   `https://sandbox-api.fedapay`; live keys route to `https://api.fedapay.com`.
2. Set `PAYMENT_FEDAPAY_LIVE_ENABLED=false`. The server rejects a live secret
   unless this explicit flag is enabled in a production deployment; Vercel
   Preview and local environments reject Live keys even if the flag is true.
   Never enable it before merchant approval and the sandbox checklist has passed.
3. Configure `PAYMENT_WEBHOOK_SECRET` with the secret for the matching
   Sandbox endpoint. In FedaPay Workbench, send signed transaction events to
   `https://<domain>/api/payment/webhook`.
4. Configure `NEXT_PUBLIC_APP_URL` to the public HTTPS application origin. The
   customer return page is `/paiement`; it only polls for the server-confirmed
   order and cannot mark an order paid on its own.
5. In the merchant dashboard, confirm which collection methods are activated
   for Benin, Togo, and Côte d’Ivoire. FedaPay’s published country list does
   not guarantee account-specific activation.

The server creates integer-XOF transactions with the payment and order IDs in
`custom_metadata`, then uses the documented transaction token endpoint for
hosted checkout. The signed webhook is verified with the installed official
`fedapay` 1.2.5 SDK and the transaction is fetched again from FedaPay before
amount, currency, identifiers, and status are accepted. Duplicate events do
not repeat the atomic confirmation or post-payment dispatch.

### 2. KKiaPay (legacy; not offered in public checkout)

1. Create or activate a merchant account at [kkiapay.me](https://kkiapay.me)
2. Create a Sandbox key set in Developers > API Keys
3. Configure `PAYMENT_PROVIDER=kkiapay`, `KKIAPAY_PUBLIC_KEY`, `KKIAPAY_PRIVATE_KEY`,
   `KKIAPAY_SECRET_KEY`, and `KKIAPAY_SANDBOX=true`
4. Test with the Sandbox phone numbers before switching to Live credentials and
   setting `KKIAPAY_SANDBOX=false`

Important: Adding the KKiaPay keys alone is not enough to launch. Production
also requires the Supabase project keys and deployed database migrations, a
public HTTPS `NEXT_PUBLIC_APP_URL`, and Upstash Redis credentials. The app
deliberately refuses to accept KKiaPay Sandbox credentials in production.

The checkout opens KKiaPay's JavaScript widget. The browser's success event is
only a notification: `/api/payment/kkiapay/verify` verifies the transaction with
the official server SDK and checks its transaction ID, amount, currency, order,
and tracking token before marking the order paid. The amount + currency check
runs BEFORE `provider_transaction_id` is persisted, so a divergent transaction
cannot poison the unique `(provider, provider_transaction_id)` index. KKiaPay
therefore does not use the generic `/api/payment/webhook` endpoint.

### 3. Supabase

1. Ensure `create_order` and `create_order_with_integer_xof_amounts` functions are deployed
2. Ensure `confirm_deposit_payment` function is deployed
3. Ensure `idempotency_keys` table exists
4. Deploy all migrations from `supabase/migrations/`
5. Apply `20261119120000_round_deposits_to_xof_units.sql` before deploying the
   matching checkout code. It rounds per-item deposits to whole XOF units,
   updates the order/payment snapshots atomically, and rejects fractional XOF
   totals. Product sale prices are also validated as whole XOF amounts.
6. `20261009190000_restrict_order_rpc_execution.sql` is applied to the production
   database (2026-10-11, after validation and approval). It restricts `create_order`
   to `service_role`; the XOF wrapper is independently restricted by its migration.
   The migration also keeps the vendor RLS helpers `order_has_vendor_items` and
   `get_my_vendor_id` executable only by `authenticated` and `service_role`; the
   order API already invokes `create_order` with the server-side admin client. The
   migration checks effective grants and aborts if they do not match the expected
   policy.
7. Before applying the unique provider-reference migration to an existing database,
   check for duplicate `(provider, provider_transaction_id)` pairs and reconcile
   any rows it reports:

```sql
SELECT provider, provider_transaction_id, count(*)
FROM public.payments
WHERE provider IS NOT NULL AND provider_transaction_id IS NOT NULL
GROUP BY provider, provider_transaction_id
HAVING count(*) > 1;
```

8. `20261011120000_restrict_order_email_recovery.sql` is prepared locally but NOT
   applied. A read-only production query on 2026-10-13 confirmed that both
   `anon` and `authenticated` can still execute the `SECURITY DEFINER`
   `get_order_by_email` RPC. It returns tracking tokens and customer data, so
   direct RPC calls bypass the IP limit on `POST /api/order/recovery`. The local
   migration revokes `PUBLIC`, `anon`, and `authenticated`, grants only
   `service_role`, and asserts those effective privileges. Treat this as an
   active production exposure until the route is deployed, the recovery flow and
   rollback/backup readiness are verified, and the owner explicitly authorizes
   applying this privilege change. Do not apply it with `db push` if unrelated
   migrations are pending.

### Production snapshot (read-only, 2026-10-13)

- The latest remote migration is `20261009190000`; the local
  `20261011120000_restrict_order_email_recovery.sql` is pending and was not
  applied. The remote privilege check confirms the client-role exposure above.
- `supabase backups list` returned no backups (`backups: []`,
  `physical_backup_data: {}`) and `pitr_enabled: false`. No restorable backup
  or restore test is confirmed. Do not apply the pending production migration
  until backup/restore readiness is established, the deployed recovery flow is
  validated, the pending migration order is reviewed, and explicit approval is
  given.
- The Vercel CLI account did not expose the expected project; production
  environment variables and deployment state therefore remain unverified.
  DNS currently resolves `www.atemi.com` to Squarespace, not Vercel.
- A second check identified the CLI user as `elvisdjogbenou-collab` and its sole
  team as `ATEMI` (`atemi`, Hobby); that team's Vercel project and domain lists
  are empty. The repository is not linked to Vercel. No project was created or
  linked.
- An additional read-only CLI query using `--scope elvisdjogbenou-collab` was
  rejected because Vercel does not accept the personal account as a scope.
  Therefore, the empty project/domain result applies to the visible `atemi`
  team only and does not establish that no project exists in another account.
- `npm audit --omit=dev --offline` completed with `found 0 vulnerabilities`
  using the current lockfile/cache. This is not a registry refresh; repeat the
  production and development audits online when network access is available.
- Online recheck: `npm audit --omit=dev` reports zero production
  vulnerabilities; the full audit reports 42 development vulnerabilities
  (35 high, 7 moderate, 0 critical). Non-forced `npm audit fix --dry-run`
  proposes no changes. The current recommendations require major upgrades to
  Tailwind CSS 4.3.3 and Jest 30.5.2. Reported vulnerable packages include
  `braces@3.0.3`, `postcss-selector-parser@6.1.4`, and `sprintf-js@1.0.3`.
  `handlebars@4.7.10` is not flagged by the current audit. Focused local
  security/payment tests pass (4 suites, 36 tests), and typecheck passes.
- A read-only production SQL check reconfirmed that `anon` and
  `authenticated` can still execute `get_order_by_email`, while `create_order`
  is service-role-only. It also confirmed that
  `has_function_privilege('public', ...)` executes successfully and returns
  `false` after the existing revocation; an earlier review claim that this
  check would error was withdrawn. No database changes were made.
- The still-executable `SECURITY DEFINER` recovery RPC returns the tracking
  token and customer/order fields; direct client access bypasses the route's
  rate limit. This is the confirmed high-severity production security blocker.
  A fresh backup inventory reports `walg_enabled: true`, `pitr_enabled: false`,
  and no listed logical or physical backups. A fresh
  `supabase migration list --linked` attempt failed because PostgreSQL rejected
  authentication for the CLI temporary login role; the last successful
  migration snapshot remains `20261009190000` remote with
  `20261011120000_restrict_order_email_recovery.sql` pending. No migration or
  privilege change was applied.
- Full local verification rerun: typecheck passed; Jest passed all 24 suites
  and 335 tests; lint passed with no ESLint warnings/errors (Next.js only
  reports the future deprecation of `next lint`); the production build passed
  and generated 70 pages/routes; `git diff --check` passed.
- Read-only RPC ACLs still show `anon` and `authenticated` can execute
  `get_order_by_email`; `create_order` and `confirm_deposit_payment` are
  service-role-only. `get_order_tracking` and `get_order_receipt` remain
  client-callable with the bearer tracking token. The proposed revocation
  preserves these token-based paths and the recovery API's service-role path.
- DNS records show Proton Mail MX, SPF, verification TXT and three DKIM CNAMEs.
  Keep them intact. Vercel's current documentation requires using the exact
  apex A and `www` CNAME values displayed by the project's domain card (the
  apex default is often `76.76.21.21`, but may be project-specific). No DNS
  record, nameserver or domain setting was changed.

### 3. Upstash Redis

1. Create account at [upstash.com](https://upstash.com)
2. Create a Redis database
3. Copy REST URL and token
4. Set environment variables:

```bash
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxx
```

**Without Upstash, financial endpoints are BLOCKED in production (fail-closed).**

### 4. WhatsApp

1. Choose a provider (Twilio, WhatsApp Cloud API, etc.)
2. Set environment variables:

```bash
WHATSAPP_PROVIDER=twilio
WHATSAPP_API_URL=https://api.twilio.com/...
WHATSAPP_API_TOKEN=xxx
```

## Security Checklist

- [ ] Production uses a patched dependency tree: `npm audit` and
      `npm audit --omit=dev` both report zero vulnerabilities
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is set and not a placeholder
- [ ] Supabase URL and anon key match the production project
- [ ] FedaPay merchant account is approved before configuring Live credentials
- [ ] `PAYMENT_FEDAPAY_LIVE_ENABLED=false` until the owner authorizes Live processing
- [ ] `PAYMENT_WEBHOOK_SECRET` is set when the selected provider uses signed webhooks
- [ ] `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set
- [ ] `.env.local` is NOT committed to git (check `.gitignore`)
- [ ] Provider callback URL uses HTTPS when the selected provider uses webhooks
- [ ] Provider payments are verified server-side before orders are confirmed
- [ ] No secrets are exposed in frontend code
- [ ] `NEXT_PUBLIC_` prefix only on non-sensitive variables
- [ ] Rate limiting is active on financial endpoints
- [ ] Idempotency is active on payment confirmation
- [ ] `anon` and `authenticated` cannot execute `public.create_order`; server-side
      guest checkout succeeds through the service-role API
- [ ] `anon` cannot execute `get_order_by_email` directly (apply
      `20261011120000_restrict_order_email_recovery.sql` after validating
      `/api/order/recovery` in production). Read-only check on 2026-10-13 found
      this is currently false for both `anon` and `authenticated`; the local
      migration now revokes both client roles, but remains unapplied.
- [ ] FedaPay `/api/payment/webhook` verifies signature, provider status,
      transaction ID, amount, and currency before confirmation

## Before Going Live

### Tests to Run

```bash
npm run lint
npm run typecheck
npm test -- --ci --runInBand
npm run build
npm audit
npm audit --omit=dev
```

### Manual Verification

1. **Create test order** via checkout
2. **Verify webhook** with provider's test mode
3. **Check receipt** only appears after payment confirmation
4. **Check notifications** only sent after payment confirmation
5. **Test payment failure**: order should not become `paid`
6. **Test duplicate webhook**: should be idempotent
7. **Test rate limiting**: excessive requests should be blocked

### Database Verification

```sql
-- Check payments table structure
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'payments';

-- Verify confirm_deposit_payment is SECURITY DEFINER
SELECT proname, prosecdef
FROM pg_proc
WHERE proname = 'confirm_deposit_payment';

-- Verify function is restricted to service_role
SELECT * FROM pg_proc_roles
WHERE proname = 'confirm_deposit_payment';
```

## Switching from Mock to Production

1. Keep `PAYMENT_PROVIDER=mock` for local simulation or use `fedapay` for
   FedaPay Sandbox validation.
2. Configure FedaPay test credentials and `PAYMENT_WEBHOOK_SECRET`; do not
   set `PAYMENT_FEDAPAY_LIVE_ENABLED=true` while merchant approval is pending.
3. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
4. Configure the Sandbox webhook and HTTPS return origin.
5. Run the FedaPay scenarios in `E2E_SANDBOX_TEST_PROCEDURE.md`.
6. Only after approval, explicitly authorize Live keys and
   `PAYMENT_FEDAPAY_LIVE_ENABLED=true` in the intended environment.

Important: The `create_order` SQL function previously hardcoded `provider: 'mock'`. Since migration `20260911120000_payment_provider_and_sync.sql`, it accepts a `p_provider` parameter and the `/api/orders` route passes the configured provider; the payments table now stores the real provider name automatically.

## Troubleshooting

### "Webhook non configuré" (501)
- `PAYMENT_PROVIDER` is `mock` or `PAYMENT_WEBHOOK_SECRET` is empty

### Financial endpoints blocked in production
- `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` missing

### "Signature invalide" (401)
- Webhook secret doesn't match provider dashboard
- Provider is sending to wrong URL

### "Paiement introuvable" (404)
- Transaction reference doesn't match any payment in DB
- Payment was not created via `create_order`

### Receipt not showing
- Payment status is not `paid`
- Check `payments` table for status

## Provider-Specific Notes

### FedaPay
- Amount: integer XOF (no fractional minor units)
- Currency: request uses documented ISO code `XOF`; the signed event and
  FedaPay transaction lookup are cross-checked before confirmation
- The server creates a transaction, then requests its hosted checkout link from
  `POST /v1/transactions/{id}/token`; the returned URL is stored for safe retries.
- Configure the signed event webhook to `https://your-domain.com/api/payment/webhook`
- Configure the customer callback as the HTTPS `/paiement` route.
- `PAYMENT_API_SECRET` and `PAYMENT_WEBHOOK_SECRET` stay server-side; the public
  API key is optional for hosted checkout.
- A live secret is blocked unless `PAYMENT_FEDAPAY_LIVE_ENABLED=true`.
- Signature header: `x-fedapay-signature`
- Event parsing accepts the official event `name` and `entity` as either an
  object or a JSON-encoded string.
- Webhook package: official `fedapay` npm SDK, `Webhook.constructEvent()`

### KKiaPay
- Amount: XOF integer (no minor-unit division)
- Client: official JavaScript widget, public key only
- Server: `@kkiapay-org/nodejs-sdk` `verify(transactionId)` using private and secret keys
- Verification endpoint: `POST /api/payment/kkiapay/verify`
- No KKiaPay webhook is trusted by the generic webhook route
