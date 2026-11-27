CREATE OR REPLACE FUNCTION public.create_order_with_integer_xof_amounts(
  p_customer_id       uuid    DEFAULT NULL::uuid,
  p_customer_name     text    DEFAULT NULL::text,
  p_customer_phone    text    DEFAULT NULL::text,
  p_customer_whatsapp text    DEFAULT NULL::text,
  p_delivery_address  text    DEFAULT NULL::text,
  p_delivery_city     text    DEFAULT NULL::text,
  p_delivery_zone_id  uuid    DEFAULT NULL::uuid,
  p_delivery_required boolean DEFAULT true,
  p_customer_notes    text    DEFAULT NULL::text,
  p_items             jsonb   DEFAULT '[]'::jsonb,
  p_customer_email    text    DEFAULT NULL::text,
  p_provider          text    DEFAULT NULL::text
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
  v_deposit numeric;
  v_balance numeric;
  v_updated_rows integer;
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

  IF v_total IS NULL OR v_total <> trunc(v_total) THEN
    RAISE EXCEPTION 'Le total de la commande doit être un montant entier en XOF';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.order_items
    WHERE order_id = v_order_id
      AND deposit_rate_snapshot IS NULL
  ) THEN
    RAISE EXCEPTION 'Le taux d’acompte de la commande est introuvable';
  END IF;

  UPDATE public.order_items
  SET
    deposit_amount_snapshot = round(unit_price * deposit_rate_snapshot / 100, 0) * quantity,
    remaining_amount_snapshot = line_total
      - round(unit_price * deposit_rate_snapshot / 100, 0) * quantity
  WHERE order_id = v_order_id
    AND deposit_rate_snapshot IS NOT NULL;

  SELECT coalesce(sum(deposit_amount_snapshot), 0)
  INTO v_deposit
  FROM public.order_items
  WHERE order_id = v_order_id;

  IF v_deposit <= 0 OR v_deposit > v_total THEN
    RAISE EXCEPTION 'Le montant de l’acompte doit être positif et inférieur au total';
  END IF;

  v_balance := v_total - v_deposit;

  UPDATE public.orders
  SET deposit_amount = v_deposit,
      delivery_balance = v_balance,
      updated_at = now()
  WHERE id = v_order_id;

  UPDATE public.payments
  SET amount = v_deposit,
      updated_at = now()
  WHERE order_id = v_order_id
    AND payment_type = 'deposit'
    AND status = 'pending';
  GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
  IF v_updated_rows <> 1 THEN
    RAISE EXCEPTION 'Le paiement initial de la commande est introuvable';
  END IF;

  v_result := jsonb_set(v_result, '{deposit_amount}', to_jsonb(v_deposit), true);
  v_result := jsonb_set(v_result, '{delivery_balance}', to_jsonb(v_balance), true);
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

DO $$
BEGIN
  IF has_function_privilege(
    'anon',
    'public.create_order_with_integer_xof_amounts(uuid,text,text,text,text,text,uuid,boolean,text,jsonb,text,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'create_order_with_integer_xof_amounts must not be executable by anon';
  END IF;
  IF has_function_privilege(
    'authenticated',
    'public.create_order_with_integer_xof_amounts(uuid,text,text,text,text,text,uuid,boolean,text,jsonb,text,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'create_order_with_integer_xof_amounts must not be executable by authenticated';
  END IF;
END;
$$;
