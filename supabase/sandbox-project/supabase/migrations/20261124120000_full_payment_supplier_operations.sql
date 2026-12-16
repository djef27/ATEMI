-- ATEMI full-payment commercial model
-- Additive migration: legacy deposit fields remain for historical orders.

DO $$
BEGIN
  ALTER TYPE public.payment_type ADD VALUE IF NOT EXISTS 'full_payment';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TYPE public.payment_type ADD VALUE IF NOT EXISTS 'supplier_payment';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS logistics_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS additional_fees NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commercial_margin NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS supplier_price_snapshot NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS logistics_fee_snapshot NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS additional_fees_snapshot NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS commercial_margin_snapshot NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS line_cost_snapshot NUMERIC(12,2);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_model TEXT NOT NULL DEFAULT 'deposit',
  ADD COLUMN IF NOT EXISTS supplier_status TEXT NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS supplier_paid_amount NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS supplier_paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS supplier_payment_method TEXT,
  ADD COLUMN IF NOT EXISTS supplier_payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS supplier_payment_proof_url TEXT,
  ADD COLUMN IF NOT EXISTS supplier_payment_declared BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS supplier_transmitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS supplier_preparation_status TEXT,
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS carrier TEXT,
  ADD COLUMN IF NOT EXISTS tracking_number TEXT,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_processed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS processed_by UUID;

CREATE INDEX IF NOT EXISTS idx_notifications_paid_admin_unprocessed
  ON public.notifications (order_id, notification_type, is_processed, created_at)
  WHERE notification_type = 'new_order_admin' AND is_processed = false;

CREATE INDEX IF NOT EXISTS idx_orders_paid_supplier_status
  ON public.orders (status, supplier_status);

-- New orders are converted from the legacy deposit transaction into one
-- integer-XOF full-payment transaction. Historical orders keep their fields.
CREATE OR REPLACE FUNCTION public.create_order_with_integer_xof_amounts(
  p_customer_id uuid DEFAULT NULL,
  p_customer_name text DEFAULT NULL,
  p_customer_phone text DEFAULT NULL,
  p_customer_whatsapp text DEFAULT NULL,
  p_delivery_address text DEFAULT NULL,
  p_delivery_city text DEFAULT NULL,
  p_delivery_zone_id uuid DEFAULT NULL,
  p_delivery_required boolean DEFAULT true,
  p_customer_notes text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_customer_email text DEFAULT NULL,
  p_provider text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public, pg_temp'
AS $function$
DECLARE
  v_result jsonb;
  v_order_id uuid;
  v_total numeric;
  v_vendor_id uuid;
  v_updated_rows integer;
  v_item record;
BEGIN
  v_result := public.create_order(
    p_customer_id,
    p_customer_name,
    p_customer_phone,
    p_customer_whatsapp,
    p_delivery_address,
    p_delivery_city,
    p_delivery_zone_id,
    p_delivery_required,
    p_customer_notes,
    p_items,
    p_customer_email,
    p_provider
  );

  v_order_id := (v_result ->> 'order_id')::uuid;

  SELECT total_amount
  INTO v_total
  FROM public.orders
  WHERE id = v_order_id
  FOR UPDATE;

  IF v_total IS NULL OR v_total <= 0 OR v_total <> trunc(v_total) THEN
    RAISE EXCEPTION 'Le montant total de la commande doit être un entier positif en XOF';
  END IF;

  UPDATE public.orders
  SET deposit_amount = v_total,
      delivery_balance = 0,
      payment_model = 'full_payment',
      supplier_status = 'waiting_supplier',
      updated_at = now()
  WHERE id = v_order_id;

  UPDATE public.order_items oi
  SET
    deposit_rate_snapshot = 100,
    deposit_amount_snapshot = oi.line_total,
    remaining_amount_snapshot = 0,
    supplier_price_snapshot = p.supplier_price,
    logistics_fee_snapshot = p.logistics_fee,
    additional_fees_snapshot = p.additional_fees,
    commercial_margin_snapshot = p.commercial_margin,
    line_cost_snapshot =
      round(p.supplier_price + p.logistics_fee + p.additional_fees, 0) * oi.quantity
  FROM public.products p
  WHERE oi.order_id = v_order_id
    AND p.id = oi.product_id;

  UPDATE public.payments
  SET payment_type = 'full_payment',
      amount = v_total,
      currency = 'XOF',
      updated_at = now()
  WHERE order_id = v_order_id
    AND payment_type = 'deposit'
    AND status = 'pending';
  GET DIAGNOSTICS v_updated_rows = ROW_COUNT;

  IF v_updated_rows <> 1 THEN
    RAISE EXCEPTION 'Le paiement initial intégral de la commande est introuvable';
  END IF;

  v_result := jsonb_set(v_result, '{deposit_amount}', to_jsonb(v_total), true);
  v_result := jsonb_set(v_result, '{delivery_balance}', to_jsonb(0), true);
  v_result := jsonb_set(v_result, '{payment_model}', to_jsonb('full_payment'), true);
  v_result := jsonb_set(v_result, '{total_amount}', to_jsonb(v_total), true);
  RETURN v_result;
END;
$function$;

ALTER FUNCTION public.create_order_with_integer_xof_amounts(
  uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text
) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_order_with_integer_xof_amounts(
  uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_with_integer_xof_amounts(
  uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text
) TO service_role;

CREATE OR REPLACE FUNCTION public.confirm_full_payment(
  p_payment_id uuid,
  p_transaction_reference text,
  p_payment_method text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public, pg_temp'
AS $function$
DECLARE
  v_payment record;
  v_order record;
  v_admin record;
  v_message text;
BEGIN
  SELECT p.*
  INTO v_payment
  FROM public.payments p
  WHERE p.id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paiement introuvable';
  END IF;

  IF v_payment.status = 'paid' THEN
    SELECT id, order_number, status
    INTO v_order
    FROM public.orders
    WHERE id = v_payment.order_id;
    RETURN jsonb_build_object(
      'success', true,
      'already_processed', true,
      'payment_id', v_payment.id,
      'order_id', v_payment.order_id,
      'order_number', v_order.order_number,
      'payment_status', 'paid',
      'order_status', v_order.status
    );
  END IF;

  IF v_payment.payment_type <> 'full_payment' THEN
    RAISE EXCEPTION 'Ce paiement n’est pas un paiement intégral';
  END IF;
  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Le paiement n’est pas en attente';
  END IF;
  IF v_payment.amount <= 0 OR v_payment.amount <> trunc(v_payment.amount) THEN
    RAISE EXCEPTION 'Montant intégral invalide';
  END IF;
  IF v_payment.currency <> 'XOF' THEN
    RAISE EXCEPTION 'Devise invalide';
  END IF;
  IF p_transaction_reference IS NULL OR trim(p_transaction_reference) = '' THEN
    RAISE EXCEPTION 'Référence de transaction obligatoire';
  END IF;

  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = v_payment.order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable';
  END IF;
  IF v_payment.amount <> v_order.total_amount THEN
    RAISE EXCEPTION 'Montant vérifié différent du total de la commande';
  END IF;
  IF v_order.status <> 'pending_payment' THEN
    RAISE EXCEPTION 'Commande dans un état invalide';
  END IF;

  UPDATE public.payments
  SET status = 'paid',
      transaction_reference = trim(p_transaction_reference),
      provider_transaction_id = coalesce(provider_transaction_id, trim(p_transaction_reference)),
      payment_method = nullif(trim(p_payment_method), ''),
      paid_at = now(),
      verified_at = now(),
      updated_at = now()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET status = 'confirmed',
      payment_model = 'full_payment',
      supplier_status = 'waiting_supplier',
      updated_at = now()
  WHERE id = v_order.id;

  INSERT INTO public.order_status_history (
    order_id, old_status, new_status, changed_by, note
  ) VALUES (
    v_order.id, v_order.status, 'confirmed', null,
    'Paiement intégral vérifié par le serveur.'
  );

  v_message :=
    'PAIEMENT INTÉGRAL CONFIRMÉ' || E'\n\n'
    || 'Commande : ' || v_order.order_number || E'\n'
    || 'Client : ' || v_order.customer_name || E'\n'
    || 'Téléphone : ' || v_order.customer_phone || E'\n'
    || 'Montant payé : ' || to_char(v_payment.amount, 'FM999G999G999') || ' XOF';

  FOR v_admin IN
    SELECT p.id, p.phone, p.whatsapp_number
    FROM public.profiles p
    WHERE p.role = 'admin' AND p.is_active = true
  LOOP
    INSERT INTO public.notifications (
      order_id, recipient_profile_id, channel, notification_type,
      recipient_phone, message, status, is_read, is_processed
    )
    SELECT v_order.id, v_admin.id, 'whatsapp', 'new_order_admin',
           coalesce(v_admin.whatsapp_number, v_admin.phone),
           v_message, 'pending', false, false
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.notifications n
      WHERE n.order_id = v_order.id
        AND n.notification_type = 'new_order_admin'
        AND n.recipient_profile_id = v_admin.id
    );
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'already_processed', false,
    'payment_id', v_payment.id,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'payment_status', 'paid',
    'order_status', 'confirmed',
    'deposit_amount', v_payment.amount,
    'delivery_balance', 0
  );
END;
$function$;

ALTER FUNCTION public.confirm_full_payment(uuid, text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.confirm_full_payment(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_full_payment(uuid, text, text) TO service_role;
