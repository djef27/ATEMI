-- MIGRATION NON APPLIQUÉE — application nécessitant autorisation explicite du propriétaire.
-- Phase 3 / invariants métier. Ce fichier est préparé localement uniquement :
-- aucune migration n'a été appliquée, aucune opération financière ni requête
-- distante n'a été effectuée. La vérification runtime nécessite une base de test
-- autorisée et reste NON VÉRIFIÉE.

-- ===========================================================================
-- BIZ-010/011/012 — le pays de paiement supporté est conservé sur la commande
-- et sur le paiement. Aucun code applicatif n'écrit sur orders.country avant
-- l'application de cette migration.
-- ===========================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS country text;

UPDATE public.orders o
SET country = (
  SELECT upper(trim(p.country))
  FROM public.payments p
  WHERE p.order_id = o.id AND p.country IS NOT NULL
  ORDER BY p.created_at DESC
  LIMIT 1
)
WHERE o.country IS NULL
  AND EXISTS (
    SELECT 1 FROM public.payments p
    WHERE p.order_id = o.id AND p.country IS NOT NULL
  );

CREATE OR REPLACE FUNCTION public.create_order_with_country(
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
  p_provider          text    DEFAULT NULL::text,
  p_country           text    DEFAULT 'BJ'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
DECLARE
  v_country text := upper(trim(p_country));
  v_result jsonb;
  v_order_id uuid;
BEGIN
  IF v_country NOT IN ('BJ', 'CI', 'TG') THEN
    RAISE EXCEPTION 'Pays de paiement non supporté';
  END IF;

  v_result := public.create_order_with_integer_xof_amounts(
    p_customer_id       => p_customer_id,
    p_customer_name     => p_customer_name,
    p_customer_phone    => p_customer_phone,
    p_customer_whatsapp => p_customer_whatsapp,
    p_delivery_address  => p_delivery_address,
    p_delivery_city     => p_delivery_city,
    p_delivery_zone_id  => p_delivery_zone_id,
    p_delivery_required => p_delivery_required,
    p_customer_notes    => p_customer_notes,
    p_items             => p_items,
    p_customer_email    => p_customer_email,
    p_provider          => p_provider
  );

  v_order_id := (v_result ->> 'order_id')::uuid;

  UPDATE public.orders
  SET country = v_country,
      reserved_until = CASE
        WHEN status = 'pending_payment' THEN now() + interval '30 minutes'
        ELSE NULL
      END,
      updated_at = now()
  WHERE id = v_order_id;

  UPDATE public.payments
  SET country = v_country
  WHERE order_id = v_order_id;

  RETURN coalesce(
    jsonb_set(v_result, '{country}', to_jsonb(v_country), true),
    v_result
  );
END;
$fn$;

ALTER FUNCTION public.create_order_with_country(uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text, text)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_order_with_country(uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_with_country(uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text, text)
  TO service_role;

-- ===========================================================================
-- BIZ-008 — confirm_full_payment doit préparer les notifications vendeur,
-- admin et client, comme confirm_deposit_payment le fait déjà.
-- ===========================================================================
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
  v_vendor record;
  v_admin record;
  v_item record;
  v_message text;
  v_vendor_message text;
  v_customer_message text;
BEGIN
  SELECT p.* INTO v_payment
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

  SELECT * INTO v_order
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

  -- Vendeurs : une seule notification par vendeur, même si plusieurs articles.
  FOR v_vendor IN
    SELECT DISTINCT v.id, v.name, v.whatsapp_number, v.phone
    FROM public.order_items oi
    INNER JOIN public.vendors v ON v.id = oi.vendor_id
    WHERE oi.order_id = v_order.id
  LOOP
    v_vendor_message :=
      '🛍️ NOUVELLE COMMANDE — PAIEMENT INTÉGRAL CONFIRMÉ' || E'\n\n' ||
      'Commande : ' || v_order.order_number || E'\n\n' ||
      'Client : ' || v_order.customer_name || E'\n' ||
      'Téléphone : ' || v_order.customer_phone || E'\n' ||
      E'\n📦 VOS PRODUITS\n';

    FOR v_item IN
      SELECT oi.product_name, oi.quantity, oi.line_total
      FROM public.order_items oi
      WHERE oi.order_id = v_order.id AND oi.vendor_id = v_vendor.id
      ORDER BY oi.created_at
    LOOP
      v_vendor_message := v_vendor_message ||
        '• ' || v_item.product_name || ' × ' || v_item.quantity ||
        ' — ' || to_char(v_item.line_total, 'FM999G999G999') || ' FCFA' || E'\n';
    END LOOP;

    v_vendor_message := v_vendor_message ||
      E'\n💰 MONTANT PAYÉ INTÉGRALEMENT : ' ||
      to_char(v_payment.amount, 'FM999G999G999') || ' FCFA' ||
      E'\n\nStatut : COMMANDE CONFIRMÉE';

    INSERT INTO public.notifications (
      order_id, recipient_vendor_id, channel, notification_type,
      recipient_phone, message, status
    )
    SELECT
      v_order.id, v_vendor.id, 'whatsapp', 'new_order_vendor',
      coalesce(v_vendor.whatsapp_number, v_vendor.phone),
      v_vendor_message, 'pending'
    WHERE coalesce(v_vendor.whatsapp_number, v_vendor.phone) IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.order_id = v_order.id
          AND n.notification_type = 'new_order_vendor'
          AND n.recipient_vendor_id = v_vendor.id
      );
  END LOOP;

  v_message :=
    '🔔 NOUVELLE COMMANDE — PAIEMENT INTÉGRAL CONFIRMÉ' || E'\n\n' ||
    'Commande : ' || v_order.order_number || E'\n' ||
    'Client : ' || v_order.customer_name || E'\n' ||
    'Téléphone : ' || v_order.customer_phone || E'\n' ||
    'Montant payé : ' || to_char(v_payment.amount, 'FM999G999G999') || ' XOF';

  FOR v_admin IN
    SELECT p.id, p.phone, p.whatsapp_number
    FROM public.profiles p
    WHERE p.role = 'admin' AND p.is_active = true
  LOOP
    INSERT INTO public.notifications (
      order_id, recipient_profile_id, channel, notification_type,
      recipient_phone, message, status
    )
    SELECT
      v_order.id, v_admin.id, 'whatsapp', 'new_order_admin',
      coalesce(v_admin.whatsapp_number, v_admin.phone),
      v_message, 'pending'
    WHERE coalesce(v_admin.whatsapp_number, v_admin.phone) IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.order_id = v_order.id
          AND n.notification_type = 'new_order_admin'
          AND n.recipient_profile_id = v_admin.id
      );
  END LOOP;

  v_customer_message :=
    '✅ COMMANDE ENREGISTRÉE ET PAYÉE' || E'\n\n' ||
    'Bonjour ' || v_order.customer_name || E'\n' ||
    'Votre commande ' || v_order.order_number || ' est payée intégralement.' || E'\n' ||
    'Montant payé : ' || to_char(v_payment.amount, 'FM999G999G999') || ' FCFA';

  INSERT INTO public.notifications (
    order_id, channel, notification_type, recipient_phone, message, status
  )
  SELECT
    v_order.id, 'whatsapp', 'new_order_customer',
    coalesce(v_order.customer_whatsapp, v_order.customer_phone),
    v_customer_message, 'pending'
  WHERE coalesce(v_order.customer_whatsapp, v_order.customer_phone) IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.order_id = v_order.id
        AND n.notification_type = 'new_order_customer'
    );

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
REVOKE ALL ON FUNCTION public.confirm_full_payment(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_full_payment(uuid, text, text)
  TO service_role;

-- ===========================================================================
-- BIZ-009 / PAY-009 — le reçu expose le statut du DERNIER paiement, quel que
-- soit son payment_type, ainsi que payment_model. Le contrat public de la RPC
-- (text, uuid) -> jsonb et les clés existantes restent inchangés ; seules des
-- clés additionnelles sont ajoutées.
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.get_order_receipt(
  p_order_number text,
  p_tracking_token uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
DECLARE
  v_order record;
  v_items jsonb;
  v_payment_status text;
  v_payment_type text;
BEGIN
  SELECT
    o.id, o.order_number, o.customer_name, o.customer_phone,
    o.customer_whatsapp, o.delivery_address, o.delivery_city,
    o.delivery_required, o.subtotal, o.delivery_fee, o.total_amount,
    o.deposit_amount, o.delivery_balance, o.status, o.payment_model,
    o.country, o.created_at
  INTO v_order
  FROM public.orders o
  WHERE o.order_number = trim(p_order_number)
    AND o.tracking_token = p_tracking_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable ou reçu invalide';
  END IF;

  SELECT p.status::text, p.payment_type::text
  INTO v_payment_status, v_payment_type
  FROM public.payments p
  WHERE p.order_id = v_order.id
  ORDER BY p.created_at DESC
  LIMIT 1;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'product_name', oi.product_name,
        'quantity', oi.quantity,
        'unit_price', oi.unit_price,
        'line_total', oi.line_total
      )
      ORDER BY oi.created_at
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  RETURN jsonb_build_object(
    'success', true,
    'receipt', jsonb_build_object(
      'order_number', v_order.order_number,
      'date', v_order.created_at,
      'customer', jsonb_build_object(
        'name', v_order.customer_name,
        'phone', v_order.customer_phone
      ),
      'items', v_items,
      'amounts', jsonb_build_object(
        'subtotal', v_order.subtotal,
        'delivery_fee', v_order.delivery_fee,
        'total', v_order.total_amount,
        'paid', v_order.deposit_amount,
        'remaining', v_order.delivery_balance
      ),
      'delivery', jsonb_build_object(
        'required', v_order.delivery_required,
        'city', v_order.delivery_city,
        'address', v_order.delivery_address
      ),
      'status', v_order.status,
      'payment_status', v_payment_status,
      'payment_type', v_payment_type,
      'payment_model', v_order.payment_model,
      'country', v_order.country
    )
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Erreur de génération du reçu';
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.get_order_receipt(text, uuid)
  TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_order_receipt(text, uuid)
  FROM PUBLIC;

-- ===========================================================================
-- BIZ-003 / BIZ-004 — réservation de stock avec expiration et restauration
-- atomique. La création via create_order_with_country pose
-- reserved_until = now() + interval '30 minutes' pour les commandes en
-- pending_payment. Aucune tâche planifiée n'est créée ici : l'exécution
-- périodique de release_expired_order_reservations nécessite une autorisation
-- séparée.
-- ===========================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS reserved_until timestamptz,
  ADD COLUMN IF NOT EXISTS stock_restored_at timestamptz;

CREATE INDEX IF NOT EXISTS orders_pending_reservation_idx
  ON public.orders (reserved_until)
  WHERE status = 'pending_payment';

CREATE OR REPLACE FUNCTION public.restore_order_stock(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
DECLARE
  v_order record;
  v_item record;
  v_product record;
  v_details jsonb := '[]'::jsonb;
  v_updated integer;
  v_total integer := 0;
BEGIN
  SELECT id, status, stock_restored_at, reserved_until
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable';
  END IF;

  IF v_order.stock_restored_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_processed', true,
      'order_id', p_order_id,
      'restored_quantity', 0,
      'details', v_details
    );
  END IF;

  IF v_order.status NOT IN ('pending_payment', 'cancelled', 'failed') THEN
    RAISE EXCEPTION 'Le stock ne peut pas être restauré pour une commande payée ou confirmée';
  END IF;

  -- Validation complète avant la première écriture : si un produit manque,
  -- l'exception annule toute la transaction (tout ou rien).
  FOR v_item IN
    SELECT oi.product_id, oi.quantity
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
    ORDER BY oi.product_id
    FOR UPDATE OF oi
  LOOP
    IF v_item.quantity IS NULL OR v_item.quantity <= 0 THEN
      RAISE EXCEPTION 'Quantité invalide lors de la restauration';
    END IF;

    -- Verrouille chaque produit avant la première écriture : si un produit
    -- manque, l'exception annule toutes les mises à jour déjà effectuées.
    SELECT id INTO v_product
    FROM public.products
    WHERE id = v_item.product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produit introuvable lors de la restauration : %', v_item.product_id;
    END IF;
  END LOOP;

  FOR v_item IN
    SELECT product_id, quantity
    FROM public.order_items
    WHERE order_id = p_order_id
    ORDER BY product_id
  LOOP
    UPDATE public.products p
    SET stock = stock + v_item.quantity, updated_at = now()
    WHERE p.id = v_item.product_id
    RETURNING id, stock INTO v_product;

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN
      RAISE EXCEPTION 'Échec de restauration du stock pour %', v_item.product_id;
    END IF;

    v_total := v_total + v_item.quantity;
    v_details := v_details || jsonb_build_object(
      'product_id', v_item.product_id,
      'requested_quantity', v_item.quantity,
      'restored_quantity', v_item.quantity,
      'stock_after', v_product.stock
    );
  END LOOP;

  UPDATE public.orders
  SET stock_restored_at = now(),
      reserved_until = NULL,
      updated_at = now()
  WHERE id = p_order_id;

  RETURN jsonb_build_object(
    'success', true,
    'already_processed', false,
    'order_id', p_order_id,
    'restored_quantity', v_total,
    'details', v_details
  );
END;
$fn$;

ALTER FUNCTION public.restore_order_stock(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.restore_order_stock(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_order_stock(uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.release_expired_order_reservations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
DECLARE
  v_order record;
  v_result jsonb;
  v_details jsonb := '[]'::jsonb;
  v_orders integer := 0;
  v_units integer := 0;
BEGIN
  FOR v_order IN
    SELECT id, order_number, reserved_until
    FROM public.orders
    WHERE status = 'pending_payment'
      AND reserved_until IS NOT NULL
      AND reserved_until <= now()
    ORDER BY reserved_until
    FOR UPDATE SKIP LOCKED
  LOOP
    v_result := public.restore_order_stock(v_order.id);

    UPDATE public.orders
    SET status = 'cancelled', updated_at = now()
    WHERE id = v_order.id;

    INSERT INTO public.order_status_history (
      order_id, old_status, new_status, changed_by, note
    ) VALUES (
      v_order.id, 'pending_payment', 'cancelled', null,
      'Réservation de stock expirée après 30 minutes sans paiement.'
    );

    v_details := v_details || jsonb_build_object(
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'restored_quantity', coalesce((v_result ->> 'restored_quantity')::integer, 0)
    );
    v_orders := v_orders + 1;
    v_units := v_units + coalesce((v_result ->> 'restored_quantity')::integer, 0);
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'orders_released', v_orders,
    'units_restored', v_units,
    'details', v_details
  );
END;
$fn$;

ALTER FUNCTION public.release_expired_order_reservations() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.release_expired_order_reservations()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations()
  TO service_role;
