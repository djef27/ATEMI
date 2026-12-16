-- Keep a durable, single active SasPay checkout session per payment.
-- A remote checkout creation cannot be made idempotent by SasPay, so an
-- ambiguous creation remains locked for manual reconciliation rather than
-- risking creation of a second session.
CREATE TABLE IF NOT EXISTS public.saspay_checkout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  provider_session_id UUID UNIQUE,
  provider_transaction_id UUID UNIQUE,
  description TEXT NOT NULL,
  transaction_reference TEXT,
  checkout_url TEXT,
  status TEXT NOT NULL DEFAULT 'creating'
    CHECK (status IN ('creating', 'pending', 'paid', 'failed', 'expired', 'cancelled', 'unknown')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT saspay_checkout_description_unique UNIQUE (description)
);

CREATE UNIQUE INDEX IF NOT EXISTS saspay_checkout_one_active_per_payment
  ON public.saspay_checkout_sessions(payment_id)
  WHERE status IN ('creating', 'pending', 'unknown');

CREATE INDEX IF NOT EXISTS saspay_checkout_latest_payment_idx
  ON public.saspay_checkout_sessions(payment_id, created_at DESC);

CREATE INDEX IF NOT EXISTS saspay_checkout_provider_transaction_idx
  ON public.saspay_checkout_sessions(provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

ALTER TABLE public.saspay_checkout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.saspay_checkout_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.saspay_checkout_sessions TO service_role;
