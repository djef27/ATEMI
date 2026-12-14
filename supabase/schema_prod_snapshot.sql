


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."app_role" AS ENUM (
    'admin',
    'vendor',
    'customer'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."delivery_status" AS ENUM (
    'pending',
    'accepted',
    'picked_up',
    'out_for_delivery',
    'delivered',
    'failed',
    'cancelled'
);


ALTER TYPE "public"."delivery_status" OWNER TO "postgres";


CREATE TYPE "public"."notification_channel" AS ENUM (
    'whatsapp',
    'email',
    'dashboard',
    'system'
);


ALTER TYPE "public"."notification_channel" OWNER TO "postgres";


CREATE TYPE "public"."notification_status" AS ENUM (
    'pending',
    'sent',
    'failed',
    'delivered',
    'sending'
);


ALTER TYPE "public"."notification_status" OWNER TO "postgres";


CREATE TYPE "public"."order_status" AS ENUM (
    'pending_payment',
    'confirmed',
    'vendor_processing',
    'ready_for_delivery',
    'assigned_to_driver',
    'out_for_delivery',
    'delivered',
    'completed',
    'cancelled',
    'failed'
);


ALTER TYPE "public"."order_status" OWNER TO "postgres";


CREATE TYPE "public"."payment_status" AS ENUM (
    'pending',
    'paid',
    'failed',
    'refunded',
    'partially_refunded'
);


ALTER TYPE "public"."payment_status" OWNER TO "postgres";


CREATE TYPE "public"."payment_type" AS ENUM (
    'deposit',
    'delivery_balance',
    'full_payment',
    'supplier_payment'
);


ALTER TYPE "public"."payment_type" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."assert_delivery_status_caller"("p_delivery_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF v_jwt_role = 'service_role' THEN
    RETURN;
  END IF;

  IF public.is_admin() THEN
    RETURN;
  END IF;

  IF public.is_driver()
     AND EXISTS (
       SELECT 1
       FROM public.deliveries d
       JOIN public.drivers dr ON d.driver_id = dr.id
       WHERE d.id = p_delivery_id
         AND dr.profile_id = auth.uid()
         AND dr.status = 'active'
     ) THEN
    RETURN;
  END IF;

  RAISE EXCEPTION 'update_delivery_status : appelant non autorisé pour cette livraison';
END;
$$;


ALTER FUNCTION "public"."assert_delivery_status_caller"("p_delivery_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."assert_server_only_context"() RETURNS "void"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'RPC financier réservé au contexte serveur (service_role)';
  END IF;
  IF v_jwt_role NOT IN ('', 'service_role') THEN
    RAISE EXCEPTION 'RPC financier réservé à service_role';
  END IF;
END;
$$;


ALTER FUNCTION "public"."assert_server_only_context"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_idempotency_key"("p_key" "text", "p_requester_type" "text", "p_requester_id" "text", "p_request_hash" "text", "p_request_method" "text", "p_request_path" "text") RETURNS TABLE("is_new" boolean, "existing_response" "jsonb")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_existing record;
BEGIN
    -- Try to insert new key
    INSERT INTO public.idempotency_keys (
        idempotency_key,
        requester_type,
        requester_id,
        request_hash,
        request_method,
        request_path
    ) VALUES (
        p_key,
        p_requester_type,
        p_requester_id,
        p_request_hash,
        p_request_method,
        p_request_path
    )
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING idempotency_key INTO v_existing;

    IF v_existing IS NOT NULL THEN
        -- New key inserted successfully
        RETURN QUERY SELECT true, NULL::jsonb;
    ELSE
        -- Key already exists, fetch existing response
        SELECT response_body
        INTO existing_response
        FROM public.idempotency_keys
        WHERE idempotency_key = p_key;

        -- Verify request hash matches (prevent same key with different payload)
        IF (SELECT request_hash FROM public.idempotency_keys WHERE idempotency_key = p_key) <> p_request_hash THEN
            RAISE EXCEPTION 'Idempotency key reuse with different request payload';
        END IF;

        RETURN QUERY SELECT false, existing_response;
    END IF;
END;
$$;


ALTER FUNCTION "public"."check_idempotency_key"("p_key" "text", "p_requester_type" "text", "p_requester_id" "text", "p_request_hash" "text", "p_request_method" "text", "p_request_path" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."claim_pending_whatsapp_notifications"("p_limit" integer DEFAULT 10) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
    v_limit integer;
    v_rows jsonb;
begin

    v_limit := coalesce(p_limit, 10);
    if v_limit < 1 then
        v_limit := 10;
    end if;

    update public.notifications n
    set
        status = 'sending',
        updated_at = now()
    where n.id in (
        select sub.id
        from public.notifications sub
        where sub.channel = 'whatsapp'
          and (
                (sub.status = 'pending'
                 and (sub.next_retry_at is null or sub.next_retry_at <= now()))
                or
                (sub.status = 'sending' and sub.updated_at < now() - interval '2 minutes')
              )
        order by sub.created_at asc
        limit v_limit
        for update skip locked
    )
    returning jsonb_agg(
        jsonb_build_object(
            'id', n.id,
            'recipient_phone', n.recipient_phone,
            'message', n.message,
            'attempts', n.attempts
        )
    ) into v_rows;

    return coalesce(v_rows, '[]'::jsonb);

end;
$$;


ALTER FUNCTION "public"."claim_pending_whatsapp_notifications"("p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_expired_trash_products"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  deleted_count integer;
BEGIN
  -- Supprimer les médias associés aux produits expirés
  DELETE FROM "public"."product_images"
  WHERE "product_id" IN (
    SELECT "id" FROM "public"."products"
    WHERE "deleted_at" IS NOT NULL
      AND "deleted_at" <= now() - interval '48 hours'
  );

  -- Supprimer les produits expirés
  DELETE FROM "public"."products"
  WHERE "deleted_at" IS NOT NULL
    AND "deleted_at" <= now() - interval '48 hours';

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;


ALTER FUNCTION "public"."cleanup_expired_trash_products"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_idempotency_keys"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM public.idempotency_keys
    WHERE expires_at < now();
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."cleanup_idempotency_keys"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."confirm_deposit_payment"("p_payment_id" "uuid", "p_transaction_reference" "text" DEFAULT NULL::"text", "p_payment_method" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
    v_payment record;
    v_order record;
    v_vendor record;
    v_admin record;
    v_item record;
    v_old_status order_status;
    v_final_transaction_ref text;
    v_vendor_message text;
    v_admin_message text;
    v_customer_message text;
    v_existing_customer_notification uuid;
begin
    if p_payment_id is null then
        raise exception 'payment_id obligatoire';
    end if;

    if p_transaction_reference is null or trim(p_transaction_reference) = '' then
        if p_payment_method = 'admin_manual' then
            v_final_transaction_ref := 'MANUAL-' || gen_random_uuid()::text;
        else
            raise exception 'Référence de transaction obligatoire';
        end if;
    else
        v_final_transaction_ref := trim(p_transaction_reference);
    end if;

    select
        p.id,
        p.order_id,
        p.payment_type,
        p.amount,
        p.currency,
        p.status,
        p.transaction_reference
    into v_payment
    from public.payments p
    where p.id = p_payment_id
    for update;

    if not found then
        raise exception 'Paiement introuvable';
    end if;

    if v_payment.payment_type <> 'deposit' then
        raise exception 'Ce paiement n''est pas un acompte';
    end if;

    if v_payment.status = 'paid' then
        return jsonb_build_object(
            'success', true,
            'already_processed', true,
            'payment_id', v_payment.id,
            'order_id', v_payment.order_id,
            'message', 'Paiement déjà confirmé'
        );
    end if;

    select
        o.id,
        o.order_number,
        o.status,
        o.customer_name,
        o.customer_phone,
        o.customer_whatsapp,
        o.delivery_address,
        o.delivery_city,
        o.delivery_required,
        o.subtotal,
        o.delivery_fee,
        o.total_amount,
        o.deposit_amount,
        o.delivery_balance
    into v_order
    from public.orders o
    where o.id = v_payment.order_id
    for update;

    if not found then
        raise exception 'Commande introuvable';
    end if;

    -- =====================================================================
    -- PAY-003: garde-fou financier AVANT toute transition paid/confirmed.
    -- Les montants XOF sont des entiers: aucun centime ni virgule n'est admis.
    -- En cas d'écart, aucune écriture n'est effectuée et la transaction
    -- PostgreSQL est annulée par l'exception.
    -- =====================================================================
    if v_payment.amount is null
       or v_payment.currency is distinct from 'XOF'
       or v_payment.amount <> floor(v_payment.amount)
    then
        raise exception 'Montant de paiement invalide: seuls les entiers XOF sont acceptés';
    end if;

    if v_payment.amount <> v_order.deposit_amount then
        raise exception 'Montant du paiement incohérent avec l''acompte de la commande';
    end if;

    v_old_status := v_order.status;

    if v_order.status <> 'pending_payment' then
        raise exception 'Commande dans un état invalide pour confirmation: %', v_order.status;
    end if;

    update public.payments
    set
        status = 'paid',
        transaction_reference = v_final_transaction_ref,
        payment_method = nullif(trim(p_payment_method), ''),
        paid_at = now(),
        updated_at = now()
    where id = v_payment.id;

    update public.orders
    set
        status = 'confirmed',
        updated_at = now()
    where id = v_order.id;

    insert into public.order_status_history (
        order_id, old_status, new_status, changed_by, note
    )
    values (
        v_order.id,
        v_old_status,
        'confirmed',
        null,
        'Acompte confirmé par le système de paiement.'
    );

    for v_vendor in
        select distinct v.id, v.name, v.whatsapp_number, v.phone
        from public.order_items oi
        inner join public.vendors v on v.id = oi.vendor_id
        where oi.order_id = v_order.id
    loop
        v_vendor_message :=
            '🛍️ NOUVELLE COMMANDE' || E'\n\n' ||
            'Commande : ' || v_order.order_number || E'\n\n' ||
            'Client : ' || v_order.customer_name || E'\n' ||
            'Téléphone : ' || v_order.customer_phone || E'\n' ||
            case when v_order.customer_whatsapp is not null
                then 'WhatsApp : ' || v_order.customer_whatsapp || E'\n'
                else '' end ||
            E'\n📦 VOS PRODUITS\n';

        for v_item in
            select oi.product_name, oi.quantity, oi.unit_price, oi.line_total
            from public.order_items oi
            where oi.order_id = v_order.id and oi.vendor_id = v_vendor.id
            order by oi.created_at
        loop
            v_vendor_message := v_vendor_message ||
                '• ' || v_item.product_name || ' × ' || v_item.quantity ||
                ' — ' || to_char(v_item.line_total, 'FM999G999G999') || ' FCFA' || E'\n';
        end loop;

        v_vendor_message := v_vendor_message ||
            E'\n📍 LIVRAISON\n' ||
            'Ville : ' || coalesce(v_order.delivery_city, 'Retrait') || E'\n' ||
            case when v_order.delivery_required
                then 'Adresse : ' || coalesce(v_order.delivery_address, 'Non renseignée') || E'\n'
                else 'Mode : Retrait client' || E'\n' end ||
            E'\n💰 RESTE À PAYER À LA LIVRAISON : ' ||
            to_char(v_order.delivery_balance, 'FM999G999G999') || ' FCFA' ||
            E'\n\nStatut : COMMANDE CONFIRMÉE';

        insert into public.notifications (
            order_id, recipient_vendor_id, channel, notification_type,
            recipient_phone, message, status
        )
        select
            v_order.id, v_vendor.id, 'whatsapp', 'new_order_vendor',
            coalesce(v_vendor.whatsapp_number, v_vendor.phone),
            v_vendor_message, 'pending'
        where not exists (
            select 1 from public.notifications n
            where n.order_id = v_order.id
              and n.recipient_vendor_id = v_vendor.id
              and n.notification_type = 'new_order_vendor'
        );
    end loop;

    v_admin_message :=
        '🔔 NOUVELLE COMMANDE CONFIRMÉE' || E'\n\n' ||
        'Commande : ' || v_order.order_number || E'\n\n' ||
        '👤 CLIENT' || E'\n' ||
        'Nom : ' || v_order.customer_name || E'\n' ||
        'Téléphone : ' || v_order.customer_phone || E'\n' ||
        case when v_order.customer_whatsapp is not null
            then 'WhatsApp : ' || v_order.customer_whatsapp || E'\n'
            else '' end ||
        E'\n📦 PRODUITS\n';

    for v_item in
        select oi.product_name, oi.quantity, oi.unit_price, oi.line_total, v.name as vendor_name
        from public.order_items oi
        left join public.vendors v on v.id = oi.vendor_id
        where oi.order_id = v_order.id
        order by oi.created_at
    loop
        v_admin_message := v_admin_message ||
            '• ' || v_item.product_name || ' × ' || v_item.quantity ||
            ' — ' || to_char(v_item.line_total, 'FM999G999G999') || ' FCFA' ||
            ' — Vendeur : ' || coalesce(v_item.vendor_name, 'Non défini') || E'\n';
    end loop;

    v_admin_message := v_admin_message ||
        E'\n💰 RÉCAPITULATIF FINANCIER\n' ||
        'Sous-total : ' || to_char(v_order.subtotal, 'FM999G999G999') || ' FCFA' || E'\n' ||
        'Livraison : ' || to_char(v_order.delivery_fee, 'FM999G999G999') || ' FCFA' || E'\n' ||
        'Total : ' || to_char(v_order.total_amount, 'FM999G999G999') || ' FCFA' || E'\n' ||
        'Acompte payé : ' || to_char(v_order.deposit_amount, 'FM999G999G999') || ' FCFA' || E'\n' ||
        'Solde produit : ' || to_char(v_order.delivery_balance, 'FM999G999G999') || ' FCFA' || E'\n\n' ||
        '📍 LIVRAISON\n' ||
        'Ville : ' || coalesce(v_order.delivery_city, 'Retrait') || E'\n' ||
        case when v_order.delivery_required
            then 'Adresse : ' || coalesce(v_order.delivery_address, 'Non renseignée')
            else 'Mode : Retrait client' end;

    for v_admin in
        select p.id, p.phone, p.whatsapp_number
        from public.profiles p
        where p.role = 'admin' and p.is_active = true
    loop
        insert into public.notifications (
            order_id, recipient_profile_id, channel, notification_type,
            recipient_phone, message, status
        )
        select
            v_order.id, v_admin.id, 'whatsapp', 'new_order_admin',
            coalesce(v_admin.whatsapp_number, v_admin.phone),
            v_admin_message, 'pending'
        where not exists (
            select 1 from public.notifications n
            where n.order_id = v_order.id
              and n.recipient_profile_id = v_admin.id
              and n.notification_type = 'new_order_admin'
        );
    end loop;

    v_customer_message :=
        '✅ COMPTE CONFIRMÉ' || E'\n\n' ||
        'Bonjour ' || v_order.customer_name || ' 👋' || E'\n' ||
        'Votre commande ' || v_order.order_number || ' est bien confirmée.' || E'\n\n' ||
        '📦 DÉTAIL' || E'\n' ||
        'Total : ' || to_char(v_order.total_amount, 'FM999G999G999') || ' FCFA' || E'\n' ||
        'Acompte payé : ' || to_char(v_order.deposit_amount, 'FM999G999G999') || ' FCFA' || E'\n' ||
        'Reste à payer à la livraison : ' || to_char(v_order.delivery_balance, 'FM999G999G999') || ' FCFA' || E'\n\n' ||
        '📍 ' || case when v_order.delivery_required
            then 'Livraison à ' || coalesce(v_order.delivery_city, '')
            else 'Retrait client' end || E'\n\n' ||
        'Merci pour votre confiance ❤️';

    select n.id
    into v_existing_customer_notification
    from public.notifications n
    where n.order_id = v_order.id
      and n.notification_type = 'new_order_customer'
    limit 1;

    if v_existing_customer_notification is null
       and coalesce(v_order.customer_whatsapp, v_order.customer_phone) is not null
    then
        insert into public.notifications (
            order_id, channel, notification_type, recipient_phone, message, status
        )
        values (
            v_order.id, 'whatsapp', 'new_order_customer',
            coalesce(v_order.customer_whatsapp, v_order.customer_phone),
            v_customer_message, 'pending'
        );
    end if;

    return jsonb_build_object(
        'success', true,
        'already_processed', false,
        'payment_id', v_payment.id,
        'order_id', v_order.id,
        'order_number', v_order.order_number,
        'payment_status', 'paid',
        'order_status', 'confirmed',
        'deposit_amount', v_order.deposit_amount,
        'delivery_balance', v_order.delivery_balance,
        'delivery_fee', v_order.delivery_fee,
        'notifications_created', true,
        'message', 'Paiement confirmé, commande confirmée et notifications préparées (vendeur, admin, client)'
    );
exception
    when others then
        raise exception 'Erreur confirmation paiement : %', sqlerrm;
end;
$$;


ALTER FUNCTION "public"."confirm_deposit_payment"("p_payment_id" "uuid", "p_transaction_reference" "text", "p_payment_method" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."confirm_full_payment"("p_payment_id" "uuid", "p_transaction_reference" "text", "p_payment_method" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public, pg_temp'
    AS $$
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
$$;


ALTER FUNCTION "public"."confirm_full_payment"("p_payment_id" "uuid", "p_transaction_reference" "text", "p_payment_method" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_delivery_when_ready"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin

    -- ========================================================
    -- On agit uniquement lorsque la commande devient
    -- ready_for_delivery
    -- ========================================================

    if new.status = 'ready_for_delivery'
       and (
            old.status is distinct from new.status
       )
    then

        -- ====================================================
        -- Une commande ne doit avoir qu'une seule livraison.
        -- La contrainte UNIQUE sur order_id protège également
        -- contre les doublons.
        -- ====================================================

        insert into public.deliveries (
            order_id,
            status,
            created_at,
            updated_at
        )

        values (
            new.id,
            'pending',
            now(),
            now()
        )

        on conflict (order_id)
        do nothing;

    end if;

    return new;

end;
$$;


ALTER FUNCTION "public"."create_delivery_when_ready"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_order"("p_customer_id" "uuid" DEFAULT NULL::"uuid", "p_customer_name" "text" DEFAULT NULL::"text", "p_customer_phone" "text" DEFAULT NULL::"text", "p_customer_whatsapp" "text" DEFAULT NULL::"text", "p_delivery_address" "text" DEFAULT NULL::"text", "p_delivery_city" "text" DEFAULT NULL::"text", "p_delivery_zone_id" "uuid" DEFAULT NULL::"uuid", "p_delivery_required" boolean DEFAULT true, "p_customer_notes" "text" DEFAULT NULL::"text", "p_items" "jsonb" DEFAULT '[]'::"jsonb", "p_customer_email" "text" DEFAULT NULL::"text", "p_provider" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$

declare
    v_order_id uuid;
    v_order_number text;

    v_subtotal numeric := 0;
    v_delivery_fee numeric := 0;
    v_total numeric := 0;
    v_deposit numeric := 0;
    v_delivery_balance numeric := 0;

    v_product record;

    v_line_total numeric;
    v_item_deposit numeric;

    -- Regroupement des lignes de panier par produit (anti-doublon + verrous
    -- dans un ordre global et stable).
    v_lines record;
    v_locked_product_id uuid;

    -- Comptages de controle (produits demandes vs produits reellement trouves).
    v_requested_products integer := 0;
    v_found_products integer := 0;

    v_customer_id uuid;

    -- Vendeur unique du panier (null si le panier melange plusieurs vendeurs).
    v_vendor_id uuid;
    v_vendor_count integer := 0;
    v_vendor_ids uuid[] := array[]::uuid[];

begin

    if p_customer_name is null
       or trim(p_customer_name) = '' then
        raise exception 'Le nom du client est obligatoire';
    end if;

    if p_customer_phone is null
       or trim(p_customer_phone) = '' then
        raise exception 'Le numero de telephone est obligatoire';
    end if;

    if p_delivery_required then

        if p_delivery_address is null
           or trim(p_delivery_address) = '' then
            raise exception 'L''adresse de livraison est obligatoire';
        end if;

        if p_delivery_city is null
           or trim(p_delivery_city) = '' then
            raise exception 'La ville de livraison est obligatoire';
        end if;

        if p_delivery_zone_id is null then
            raise exception 'La zone de livraison est obligatoire';
        end if;

    end if;

    -- auth.uid() prime toujours sur p_customer_id : impossible de rattacher une
    -- commande a un autre compte, meme pour un appel anon.
    if auth.uid() is not null then
        v_customer_id := auth.uid();
    else
        v_customer_id := p_customer_id;
    end if;

    if p_items is null
       or jsonb_array_length(p_items) = 0 then
        raise exception 'Le panier est vide';
    end if;

    -- Identifiants de produit exploitables (le cast uuid lÃ¨verait une erreur
    -- opaque pour une valeur non conforme).
    if exists (
        select 1
        from jsonb_array_elements(p_items) l
        where l.value ->> 'product_id' is null
           or (l.value ->> 'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ) then
        raise exception 'Identifiant de produit invalide';
    end if;

    -- ---------------------------------------------------------------------
    -- VERROUILLAGE en une passe, dans un ordre total et stable (p.id).
    -- Deux paniers contenant les memes produits ([A,B] et [B,A]) acquierent
    -- donc les memes verrous dans le meme ordre -> plus d'interblocage (40P01).
    -- Impossible de combiner FOR UPDATE et GROUP BY dans la meme requete, d'ou
    -- les deux passes.
    -- ---------------------------------------------------------------------
    for v_locked_product_id in
        select p.id
        from public.products p
        where p.id in (
            select distinct (value ->> 'product_id')::uuid
            from jsonb_array_elements(p_items)
        )
        order by p.id
        for update
    loop
        null;
    end loop;

    -- Tous les produits du panier doivent exister : sinon une ligne du panier
    -- disparaitrait silencieusement des totaux.
    select count(distinct (value ->> 'product_id')::uuid)
    into v_requested_products
    from jsonb_array_elements(p_items);

    select count(*)
    into v_found_products
    from public.products p
    where p.id in (
        select distinct (value ->> 'product_id')::uuid
        from jsonb_array_elements(p_items)
    );

    if v_found_products < v_requested_products then
        raise exception 'Produit introuvable dans le panier';
    end if;

    -- ---------------------------------------------------------------------
    -- Controle + calcul des totaux. Les verrous sont deja detenus par la passe
    -- ci-dessus, et les quantites sont cumulees par produit : un produit
    -- present deux fois dans p_items ne peut plus passer deux fois le controle
    -- de stock (avant : stock negatif possible + totaux gonfles).
    -- ---------------------------------------------------------------------
    for v_lines in
        select
            p.id,
            p.vendor_id,
            p.name,
            p.selling_price,
            p.stock,
            p.status,
            p.deposit_rate,
            (p.deleted_at is not null) as is_trashed,
            sum(l.quantity)::integer as quantity

        from (
            select
                (value ->> 'product_id')::uuid as product_id,
                coalesce((value ->> 'quantity')::integer, 0) as quantity
            from jsonb_array_elements(p_items)
        ) l

        join public.products p on p.id = l.product_id

        group by
            p.id,
            p.vendor_id,
            p.name,
            p.selling_price,
            p.stock,
            p.status,
            p.deposit_rate,
            p.deleted_at
    loop

        if v_lines.quantity <= 0 then
            raise exception 'Quantite invalide';
        end if;

        if v_lines.status <> 'active' or v_lines.is_trashed then
            raise exception
                'Le produit "%" n''est plus disponible',
                v_lines.name;
        end if;

        if v_lines.stock < v_lines.quantity then
            raise exception
                'Stock insuffisant pour "%"',
                v_lines.name;
        end if;

        v_line_total :=
            v_lines.selling_price * v_lines.quantity;

        v_item_deposit :=
            round(v_lines.selling_price * v_lines.deposit_rate / 100, 2) * v_lines.quantity;

        v_subtotal :=
            v_subtotal + v_line_total;

        v_deposit :=
            v_deposit + v_item_deposit;

        -- BIZ-005 : compter les vendeurs DISTINCTS, pas les lignes produit.
        -- Deux articles d'un même vendeur n'augmentent pas le compteur :
        -- la commande reste mono-vendeur et conserve orders.vendor_id.
        if not (v_lines.vendor_id = any(v_vendor_ids)) then
            v_vendor_ids := array_append(v_vendor_ids, v_lines.vendor_id);
            v_vendor_count := v_vendor_count + 1;
            v_vendor_id := v_lines.vendor_id;
        end if;

    end loop;

    if v_vendor_count = 0 then
        raise exception 'Aucun produit valide dans le panier';
    end if;

    -- vendors mono-vendeur : alimente orders.vendor_id (liste vendeur + RLS).
    -- Panier multi-vendeurs : NULL, la lecture vendeur se fait via order_items.
    if v_vendor_count > 1 then
        v_vendor_id := null;
    end if;

    if p_delivery_required then

        select delivery_fee
        into v_delivery_fee

        from public.delivery_zones

        where id = p_delivery_zone_id
          and is_available = true
          -- is_active est le kill-switch admin : sans ce filtre une zone
          -- desactivee continuait d'etre acceptee au checkout (RLS est contourne
          -- ici car la fonction est SECURITY DEFINER).
          and is_active = true;

        if not found then
            raise exception
                'Zone de livraison indisponible';
        end if;

    else

        v_delivery_fee := 0;

    end if;

    v_total :=
        v_subtotal + v_delivery_fee;

    -- FIX: delivery_balance inclut les frais de livraison, sinon
    -- total_amount != deposit_amount + delivery_balance et la contrainte
    -- orders_total_split_check rejette la commande.
    v_delivery_balance :=
        v_total - v_deposit;

    v_order_number :=
        'CMD-' ||
        to_char(now(), 'YYYYMMDD-HH24MISS') ||
        '-' ||
        upper(
            substr(
                replace(gen_random_uuid()::text, '-', ''),
                1,
                6
            )
        );

    insert into public.orders (

        order_number,
        vendor_id,
        customer_id,

        customer_name,
        customer_phone,
        customer_whatsapp,
        customer_email,

        delivery_address,
        delivery_city,
        delivery_zone_id,
        delivery_required,

        subtotal,
        delivery_fee,
        total_amount,

        deposit_amount,
        delivery_balance,

        status,
        customer_notes

    )

    values (

        v_order_number,
        v_vendor_id,
        v_customer_id,

        trim(p_customer_name),
        trim(p_customer_phone),
        nullif(trim(p_customer_whatsapp), ''),
        nullif(lower(trim(p_customer_email)), ''),

        case
            when p_delivery_required
            then trim(p_delivery_address)
            else null
        end,

        case
            when p_delivery_required
            then trim(p_delivery_city)
            else null
        end,

        case
            when p_delivery_required
            then p_delivery_zone_id
            else null
        end,

        p_delivery_required,

        v_subtotal,
        v_delivery_fee,
        v_total,

        v_deposit,
        v_delivery_balance,

        'pending_payment',
        nullif(trim(p_customer_notes), '')

    )

    returning id, order_number
    into v_order_id, v_order_number;

    for v_lines in
        select
            p.id,
            p.vendor_id,
            p.name,
            p.selling_price,
            p.deposit_rate,
            sum(l.quantity)::integer as quantity

        from (
            select
                (value ->> 'product_id')::uuid as product_id,
                coalesce((value ->> 'quantity')::integer, 0) as quantity
            from jsonb_array_elements(p_items)
        ) l

        join public.products p on p.id = l.product_id

        group by p.id, p.vendor_id, p.name, p.selling_price, p.deposit_rate

        order by p.id
    loop
        v_line_total :=
            v_lines.selling_price * v_lines.quantity;

        v_item_deposit :=
            round(v_lines.selling_price * v_lines.deposit_rate / 100, 2) * v_lines.quantity;

        insert into public.order_items (

            order_id,
            product_id,
            vendor_id,

            product_name,
            quantity,

            unit_price,
            line_total,

            deposit_rate_snapshot,
            deposit_amount_snapshot,
            remaining_amount_snapshot

        )

        values (

            v_order_id,
            v_lines.id,
            v_lines.vendor_id,

            v_lines.name,
            v_lines.quantity,

            v_lines.selling_price,
            v_line_total,

            v_lines.deposit_rate,
            v_item_deposit,
            v_line_total - v_item_deposit

        );

        update public.products

        set
            stock = stock - v_lines.quantity,
            updated_at = now()

        where id = v_lines.id;

    end loop;

    insert into public.payments (

        order_id,
        payment_type,
        amount,
        currency,
        status,
        payment_method,
        provider

    )

    values (

        v_order_id,
        'deposit',
        v_deposit,
        'XOF',
        'pending',
        null,
        p_provider

    );

    insert into public.order_status_history (

        order_id,
        old_status,
        new_status,
        changed_by,
        note

    )

    values (

        v_order_id,
        null,
        'pending_payment',
        v_customer_id,
        'Commande creee. En attente de confirmation du paiement initial.'

    );

    return jsonb_build_object(

        'success', true,

        'order_id', v_order_id,

        'order_number', v_order_number,

        'tracking_token', (select tracking_token from public.orders where id = v_order_id),

        'subtotal', v_subtotal,

        'delivery_fee', v_delivery_fee,

        'total_amount', v_total,

        'deposit_amount', v_deposit,

        'delivery_balance', v_delivery_balance,

        'payment_status', 'pending',

        'order_status', 'pending_payment'

    );

exception

    when others then

        raise exception
            'Erreur creation commande : %',
            sqlerrm;

end;

$_$;


ALTER FUNCTION "public"."create_order"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_order_with_country"("p_customer_id" "uuid" DEFAULT NULL::"uuid", "p_customer_name" "text" DEFAULT NULL::"text", "p_customer_phone" "text" DEFAULT NULL::"text", "p_customer_whatsapp" "text" DEFAULT NULL::"text", "p_delivery_address" "text" DEFAULT NULL::"text", "p_delivery_city" "text" DEFAULT NULL::"text", "p_delivery_zone_id" "uuid" DEFAULT NULL::"uuid", "p_delivery_required" boolean DEFAULT true, "p_customer_notes" "text" DEFAULT NULL::"text", "p_items" "jsonb" DEFAULT '[]'::"jsonb", "p_customer_email" "text" DEFAULT NULL::"text", "p_provider" "text" DEFAULT NULL::"text", "p_country" "text" DEFAULT 'BJ'::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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
$$;


ALTER FUNCTION "public"."create_order_with_country"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text", "p_country" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_order_with_integer_xof_amounts"("p_customer_id" "uuid" DEFAULT NULL::"uuid", "p_customer_name" "text" DEFAULT NULL::"text", "p_customer_phone" "text" DEFAULT NULL::"text", "p_customer_whatsapp" "text" DEFAULT NULL::"text", "p_delivery_address" "text" DEFAULT NULL::"text", "p_delivery_city" "text" DEFAULT NULL::"text", "p_delivery_zone_id" "uuid" DEFAULT NULL::"uuid", "p_delivery_required" boolean DEFAULT true, "p_customer_notes" "text" DEFAULT NULL::"text", "p_items" "jsonb" DEFAULT '[]'::"jsonb", "p_customer_email" "text" DEFAULT NULL::"text", "p_provider" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public, pg_temp'
    AS $$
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
  v_result := jsonb_set(v_result, '{payment_model}', to_jsonb('full_payment'::text), true);
  v_result := jsonb_set(v_result, '{total_amount}', to_jsonb(v_total), true);
  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."create_order_with_integer_xof_amounts"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enforce_profiles_role_guard"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_jwt_role      text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_server_context boolean := (v_jwt_role = 'service_role' OR auth.uid() IS NULL);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_server_context THEN
      RETURN NEW;
    END IF;
    -- Client authentifié : les valeurs envoyées sont ignorées.
    NEW.role := 'customer'::public.app_role;
    NEW.is_active := true;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF v_server_context THEN
      RETURN NEW;
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Modification de role/is_active réservée au service_role';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."enforce_profiles_role_guard"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_admin_order_summary"("p_order_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
    v_order jsonb;
    v_items jsonb;
    v_vendors jsonb;
    v_is_admin boolean := false;
begin

    -- ========================================================
    -- CONTRÔLE D'ACCÈS
    -- ========================================================

    -- Autoriser uniquement :
    -- 1. le service_role
    -- 2. un utilisateur authentifié dont le profil est admin

    if coalesce(auth.role(), '') = 'service_role' then
        v_is_admin := true;

    elsif auth.uid() is not null then

        select exists (
            select 1
            from public.profiles p
            where p.id = auth.uid()
              and p.role = 'admin'
              and p.is_active = true
        )
        into v_is_admin;

    end if;


    if not v_is_admin then
        raise exception 'Accès administrateur requis';
    end if;


    -- ========================================================
    -- 1. INFORMATIONS GÉNÉRALES DE LA COMMANDE
    -- ========================================================

    select jsonb_build_object(

        'id', o.id,

        'order_number',
            o.order_number,

        'status',
            o.status,

        'created_at',
            o.created_at,

        'updated_at',
            o.updated_at,

        'customer',
        jsonb_build_object(
            'name', o.customer_name,
            'phone', o.customer_phone,
            'whatsapp', o.customer_whatsapp,
            'city', o.delivery_city,
            'address', o.delivery_address
        ),

        'delivery',
        jsonb_build_object(
            'required', o.delivery_required,
            'fee', o.delivery_fee
        ),

        'amounts',
        jsonb_build_object(
            'subtotal', o.subtotal,
            'total', o.total_amount,
            'deposit_paid', o.deposit_amount,
            'remaining', o.delivery_balance
        )

    )

    into v_order

    from public.orders o

    where o.id = p_order_id;


    if v_order is null then
        raise exception 'Commande introuvable';
    end if;


    -- ========================================================
    -- 2. PRODUITS COMMANDÉS
    -- ========================================================

    select coalesce(

        jsonb_agg(

            jsonb_build_object(

                'product_id',
                    oi.product_id,

                'product_name',
                    oi.product_name,

                'vendor_id',
                    oi.vendor_id,

                'quantity',
                    oi.quantity,

                'unit_price',
                    oi.unit_price,

                'line_total',
                    oi.line_total

            )

            order by oi.created_at

        ),

        '[]'::jsonb

    )

    into v_items

    from public.order_items oi

    where oi.order_id = p_order_id;


    -- ========================================================
    -- 3. VENDEURS CONCERNÉS
    -- ========================================================

    select coalesce(

        jsonb_agg(

            jsonb_build_object(

                'vendor_id',
                    v.id,

                'vendor_name',
                    v.name,

                'phone',
                    v.phone,

                'whatsapp_number',
                    v.whatsapp_number,

                'status',
                    v.status

            )

            order by v.name

        ),

        '[]'::jsonb

    )

    into v_vendors

    from public.vendors v

    where v.id in (

        select distinct oi.vendor_id

        from public.order_items oi

        where oi.order_id = p_order_id
          and oi.vendor_id is not null

    );


    -- ========================================================
    -- 4. RÉSULTAT
    -- ========================================================

    return jsonb_build_object(

        'success', true,

        'order', v_order,

        'items', v_items,

        'vendors', v_vendors

    );

end;
$$;


ALTER FUNCTION "public"."get_admin_order_summary"("p_order_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_role"() RETURNS "public"."app_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    select role
    from public.profiles
    where id = auth.uid()
    limit 1;
$$;


ALTER FUNCTION "public"."get_my_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_vendor_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT v.id
  FROM public.vendors v
  WHERE v.profile_id = auth.uid()
    AND v.status = 'active'
  LIMIT 1;
$$;


ALTER FUNCTION "public"."get_my_vendor_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_order_by_email"("p_order_number" "text", "p_email" "text") RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT jsonb_build_object(
    'found', true,
    'order_number', o.order_number,
    'tracking_token', o.tracking_token,
    'status', o.status,
    'total_amount', o.total_amount,
    'deposit_amount', o.deposit_amount,
    'delivery_balance', o.delivery_balance,
    'currency', 'XOF',
    'customer_name', o.customer_name,
    'customer_phone', o.customer_phone,
    'delivery_city', o.delivery_city,
    'created_at', o.created_at
  )
  FROM public.orders o
  WHERE o.order_number = p_order_number
    AND o.customer_email = lower(trim(p_email))
  LIMIT 1;
$$;


ALTER FUNCTION "public"."get_order_by_email"("p_order_number" "text", "p_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_order_receipt"("p_order_number" "text", "p_tracking_token" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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
$$;


ALTER FUNCTION "public"."get_order_receipt"("p_order_number" "text", "p_tracking_token" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_order_tracking"("p_order_number" "text", "p_tracking_token" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
    v_order record;
    v_items jsonb;
begin

    select
        o.id,
        o.order_number,
        o.customer_name,
        o.delivery_city,
        o.delivery_required,
        o.delivery_address,
        o.subtotal,
        o.delivery_fee,
        o.total_amount,
        o.deposit_amount,
        o.delivery_balance,
        o.status,
        o.created_at,
        o.updated_at

    into v_order

    from public.orders o

    where o.order_number = trim(p_order_number)
      and o.tracking_token = p_tracking_token;

    if not found then
        raise exception
            'Commande introuvable ou lien de suivi invalide';
    end if;

    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'product_name', oi.product_name,
                'quantity', oi.quantity,
                'unit_price', oi.unit_price,
                'line_total', oi.line_total
            )
            order by oi.created_at
        ),
        '[]'::jsonb
    )
    into v_items
    from public.order_items oi
    where oi.order_id = v_order.id;

    return jsonb_build_object(
        'success', true,
        'order', jsonb_build_object(
            'order_number', v_order.order_number,
            'customer_name', v_order.customer_name,
            'items', v_items,
            'subtotal', v_order.subtotal,
            'delivery_fee', v_order.delivery_fee,
            'total_amount', v_order.total_amount,
            'deposit_amount', v_order.deposit_amount,
            'delivery_balance', v_order.delivery_balance,
            'delivery_required', v_order.delivery_required,
            'delivery_city', v_order.delivery_city,
            'delivery_address', v_order.delivery_address,
            'status', v_order.status,
            'created_at', v_order.created_at,
            'updated_at', v_order.updated_at
        )
    );

exception
    when others then
        -- Generic message only: the raw SQL error detail must never reach
        -- the browser of an unauthenticated caller.
        raise exception 'Erreur de récupération du suivi';
end;
$$;


ALTER FUNCTION "public"."get_order_tracking"("p_order_number" "text", "p_tracking_token" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    select exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and role = 'admin'
          and is_active = true
    );
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_customer_of_order"("check_order_id" "uuid") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM orders
    WHERE id = check_order_id
    AND customer_id = auth.uid()
  );
$$;


ALTER FUNCTION "public"."is_customer_of_order"("check_order_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_driver"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.drivers d
    JOIN public.profiles p ON p.id = d.profile_id
    WHERE d.profile_id = auth.uid()
      AND d.status = 'active'
      AND p.is_active = true
  );
$$;


ALTER FUNCTION "public"."is_driver"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_product_visible"("p_status" "text", "p_deleted_at" timestamp with time zone) RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT p_status = 'active'
    AND p_deleted_at IS NULL;
$$;


ALTER FUNCTION "public"."is_product_visible"("p_status" "text", "p_deleted_at" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_vendor"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    select exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and role = 'vendor'
          and is_active = true
    );
$$;


ALTER FUNCTION "public"."is_vendor"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_vendor_of_order"("check_order_id" "uuid") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM order_items
    WHERE order_id = check_order_id
    AND vendor_id = get_my_vendor_id()
  );
$$;


ALTER FUNCTION "public"."is_vendor_of_order"("check_order_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."order_has_vendor_items"("p_order_id" "uuid", "p_vendor_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.order_items oi
        WHERE oi.order_id = p_order_id
          AND oi.vendor_id = p_vendor_id
    );
$$;


ALTER FUNCTION "public"."order_has_vendor_items"("p_order_id" "uuid", "p_vendor_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prepare_admin_order_notification"("p_order_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
    v_order record;
    v_admin_profile record;
    v_message text;
    v_notification_id uuid;
begin

    -- ========================================================
    -- 1. Récupérer la commande
    -- ========================================================

    select
        o.*
    into v_order
    from public.orders o
    where o.id = p_order_id;

    if not found then
        raise exception 'Commande introuvable';
    end if;


    -- ========================================================
    -- 2. Chercher le profil administrateur actif
    -- ========================================================

    select
        p.id,
        p.full_name,
        p.phone,
        p.whatsapp_number
    into v_admin_profile
    from public.profiles p
    where p.role = 'admin'
      and p.is_active = true
    order by p.created_at
    limit 1;


    if not found then
        raise exception 'Aucun administrateur actif trouvé';
    end if;


    -- ========================================================
    -- 3. Construire le message ADMIN
    -- ========================================================

    v_message :=
        '🔔 NOUVELLE COMMANDE' || E'\n\n' ||

        'Commande : ' ||
        v_order.order_number ||
        E'\n\n' ||

        'Client : ' ||
        v_order.customer_name ||
        E'\n' ||

        'Téléphone : ' ||
        v_order.customer_phone ||
        E'\n' ||

        coalesce(
            'WhatsApp : ' ||
            v_order.customer_whatsapp ||
            E'\n',
            ''
        ) ||

        E'\n' ||

        'Ville : ' ||
        v_order.delivery_city ||
        E'\n' ||

        'Adresse : ' ||
        v_order.delivery_address ||
        E'\n\n' ||

        'Sous-total : ' ||
        v_order.subtotal ||
        ' FCFA' ||
        E'\n' ||

        'Livraison : ' ||
        v_order.delivery_fee ||
        ' FCFA' ||
        E'\n' ||

        'TOTAL : ' ||
        v_order.total_amount ||
        ' FCFA' ||
        E'\n\n' ||

        'ACOMPTE PAYÉ : ' ||
        v_order.deposit_amount ||
        ' FCFA' ||
        E'\n' ||

        'RESTE À PAYER : ' ||
        v_order.delivery_balance ||
        ' FCFA' ||
        E'\n\n' ||

        'Statut : CONFIRMÉE';


    -- ========================================================
    -- 4. Éviter un doublon
    -- ========================================================

    select n.id
    into v_notification_id
    from public.notifications n
    where n.order_id = p_order_id
      and n.recipient_profile_id = v_admin_profile.id
      and n.notification_type = 'new_order_admin'
    limit 1;


    -- ========================================================
    -- 5. Créer la notification si elle n'existe pas
    -- ========================================================

    if v_notification_id is null then

        insert into public.notifications (
            order_id,
            recipient_profile_id,
            channel,
            notification_type,
            recipient_phone,
            message,
            status
        )

        values (
            p_order_id,
            v_admin_profile.id,
            'whatsapp',
            'new_order_admin',
            v_admin_profile.whatsapp_number,
            v_message,
            'pending'
        )

        returning id
        into v_notification_id;

    end if;


    -- ========================================================
    -- 6. Retourner le résultat
    -- ========================================================

    return jsonb_build_object(
        'success', true,
        'order_id', p_order_id,
        'notification_id', v_notification_id,
        'recipient_profile_id', v_admin_profile.id
    );

end;
$$;


ALTER FUNCTION "public"."prepare_admin_order_notification"("p_order_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prepare_order_notifications"("p_order_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
    v_order record;
    v_vendor record;

    v_vendor_count integer := 0;
    v_notification_count integer := 0;

    v_vendor_message text;
    v_admin_message text;

begin

    -- ========================================================
    -- 1. Récupérer la commande
    -- ========================================================

    select
        o.*
    into v_order
    from public.orders o
    where o.id = p_order_id;

    if not found then
        raise exception 'Commande introuvable';
    end if;


    -- ========================================================
    -- 2. Vérifier que la commande est confirmée
    -- ========================================================

    if v_order.status not in (
        'confirmed',
        'vendor_processing',
        'ready_for_delivery'
    ) then

        raise exception
            'La commande n''est pas dans un état permettant la notification';

    end if;


    -- ========================================================
    -- 3. Créer une notification pour chaque vendeur concerné
    -- ========================================================

    for v_vendor in

        select distinct
            v.id,
            v.name,
            v.phone,
            v.whatsapp_number

        from public.vendors v

        inner join public.order_items oi
            on oi.vendor_id = v.id

        where oi.order_id = p_order_id

          and v.whatsapp_number is not null

    loop

        v_vendor_count := v_vendor_count + 1;


        -- ----------------------------------------------------
        -- Construire le message vendeur
        -- ----------------------------------------------------

        select
            '🛍️ NOUVELLE COMMANDE' || E'\n\n' ||

            'Commande : ' || v_order.order_number || E'\n\n' ||

            'Client : ' || v_order.customer_name || E'\n' ||

            'Téléphone : ' || v_order.customer_phone || E'\n' ||

            coalesce(
                'WhatsApp : ' || v_order.customer_whatsapp || E'\n',
                ''
            ) ||

            E'\n' ||

            'Livraison : ' ||
                case
                    when v_order.delivery_required
                    then v_order.delivery_city
                    else 'Retrait'
                end
                || E'\n' ||

            case
                when v_order.delivery_required
                then 'Adresse : ' || v_order.delivery_address || E'\n'
                else ''
            end ||

            E'\n' ||

            'Frais de livraison : ' ||
                v_order.delivery_fee ||
                ' FCFA' || E'\n\n' ||

            '💰 RESTE À PAYER À LA LIVRAISON : ' ||
                v_order.delivery_balance ||
                ' FCFA' || E'\n\n' ||

            'Statut : Commande confirmée'

        into v_vendor_message;


        -- ----------------------------------------------------
        -- Enregistrer la notification
        -- ----------------------------------------------------

        insert into public.notifications (
            order_id,
            recipient_vendor_id,
            channel,
            notification_type,
            recipient_phone,
            message,
            status
        )

        values (
            p_order_id,
            v_vendor.id,
            'whatsapp',
            'new_order_vendor',
            v_vendor.whatsapp_number,
            v_vendor_message,
            'pending'
        );

        v_notification_count := v_notification_count + 1;

    end loop;


    -- ========================================================
    -- 4. Préparer la notification ADMIN
    -- ========================================================

    v_admin_message :=
        '🔔 NOUVELLE COMMANDE' || E'\n\n' ||

        'Commande : ' ||
        v_order.order_number ||
        E'\n\n' ||

        'Client : ' ||
        v_order.customer_name ||
        E'\n' ||

        'Téléphone : ' ||
        v_order.customer_phone ||
        E'\n\n' ||

        'Total : ' ||
        v_order.total_amount ||
        ' FCFA' || E'\n' ||

        'Acompte payé : ' ||
        v_order.deposit_amount ||
        ' FCFA' || E'\n' ||

        'Reste : ' ||
        v_order.delivery_balance ||
        ' FCFA' || E'\n' ||

        'Livraison : ' ||
        v_order.delivery_fee ||
        ' FCFA' || E'\n\n' ||

        'Statut : CONFIRMÉE';


    -- ========================================================
    -- 5. Retourner le résultat
    -- ========================================================

    return jsonb_build_object(

        'success', true,

        'order_id', p_order_id,

        'order_number',
            v_order.order_number,

        'vendors_notified',
            v_vendor_count,

        'notifications_created',
            v_notification_count,

        'admin_message',
            v_admin_message

    );

end;
$$;


ALTER FUNCTION "public"."prepare_order_notifications"("p_order_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prepare_vendor_order_notification"("p_order_id" "uuid", "p_vendor_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
    v_order record;
    v_vendor record;
    v_items jsonb;
    v_vendor_subtotal numeric;
begin

    -- ========================================================
    -- 1. Vérifier la commande
    -- ========================================================

    select
        o.id,
        o.order_number,
        o.customer_name,
        o.customer_phone,
        o.customer_whatsapp,
        o.delivery_address,
        o.delivery_city,
        o.delivery_zone_id,
        o.delivery_required,
        o.delivery_fee,
        o.total_amount,
        o.deposit_amount,
        o.delivery_balance,
        o.status,
        o.created_at

    into v_order

    from public.orders o

    where o.id = p_order_id;


    if not found then
        raise exception 'Commande introuvable';
    end if;


    -- ========================================================
    -- 2. Vérifier le vendeur
    -- ========================================================

    select
        v.id,
        v.name,
        v.whatsapp_number,
        v.phone,
        v.status

    into v_vendor

    from public.vendors v

    where v.id = p_vendor_id;


    if not found then
        raise exception 'Vendeur introuvable';
    end if;


    -- ========================================================
    -- 3. Récupérer UNIQUEMENT les produits de ce vendeur
    -- ========================================================

    select
        coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'product_name', oi.product_name,
                    'quantity', oi.quantity,
                    'unit_price', oi.unit_price,
                    'line_total', oi.line_total
                )
                order by oi.created_at
            ),
            '[]'::jsonb
        ),
        coalesce(sum(oi.line_total), 0)

    into
        v_items,
        v_vendor_subtotal

    from public.order_items oi

    where oi.order_id = p_order_id
      and oi.vendor_id = p_vendor_id;


    -- ========================================================
    -- 4. Vérifier que ce vendeur possède bien des articles
    -- ========================================================

    if v_items = '[]'::jsonb then

        raise exception
            'Ce vendeur ne possède aucun article dans cette commande';

    end if;


    -- ========================================================
    -- 5. Construire les informations destinées au vendeur
    -- ========================================================

    return jsonb_build_object(

        'success', true,

        'vendor',
        jsonb_build_object(
            'id', v_vendor.id,
            'name', v_vendor.name,
            'whatsapp_number', v_vendor.whatsapp_number
        ),

        'order',
        jsonb_build_object(

            'order_id',
                v_order.id,

            'order_number',
                v_order.order_number,

            'created_at',
                v_order.created_at,

            'customer',
            jsonb_build_object(
                'name', v_order.customer_name,
                'phone', v_order.customer_phone,
                'whatsapp', v_order.customer_whatsapp
            ),

            'delivery',
            jsonb_build_object(
                'required', v_order.delivery_required,
                'city', v_order.delivery_city,
                'address', v_order.delivery_address
            ),

            'items',
                v_items,

            'vendor_subtotal',
                v_vendor_subtotal,

            'delivery_fee',
                v_order.delivery_fee,

            'deposit_paid',
                v_order.deposit_amount,

            'remaining_to_collect',
                v_order.delivery_balance,

            'status',
                v_order.status

        )

    );

end;
$$;


ALTER FUNCTION "public"."prepare_vendor_order_notification"("p_order_id" "uuid", "p_vendor_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."product_sales_counts"("p_product_ids" "uuid"[]) RETURNS TABLE("product_id" "uuid", "sales_count" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if p_product_ids is not null
     and coalesce(array_length(p_product_ids, 1), 0) > 1000 then
    raise exception 'Trop de produits demandés pour le classement des ventes';
  end if;

  return query
    select oi.product_id,
           coalesce(sum(oi.quantity), 0)::bigint as total_sold
      from public.order_items oi
     where p_product_ids is null
        or oi.product_id = any (p_product_ids)
     group by oi.product_id;
end;
$$;


ALTER FUNCTION "public"."product_sales_counts"("p_product_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."release_expired_order_reservations"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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
$$;


ALTER FUNCTION "public"."release_expired_order_reservations"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."restore_order_stock"("p_order_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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
$$;


ALTER FUNCTION "public"."restore_order_stock"("p_order_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."store_idempotency_response"("p_key" "text", "p_response_status" integer, "p_response_body" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    UPDATE public.idempotency_keys
    SET
        response_status = p_response_status,
        response_body = p_response_body,
        processed_at = now()
    WHERE idempotency_key = p_key;
END;
$$;


ALTER FUNCTION "public"."store_idempotency_response"("p_key" "text", "p_response_status" integer, "p_response_body" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_order_notifications"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin

    -- ========================================================
    -- Déclencher uniquement lors du passage à CONFIRMED
    -- ========================================================

    if new.status = 'confirmed'
       and old.status is distinct from new.status
    then

        -- ----------------------------------------------------
        -- Notifications vendeurs
        -- ----------------------------------------------------

        perform public.prepare_order_notifications(new.id);


        -- ----------------------------------------------------
        -- Notification administrateur
        -- ----------------------------------------------------

        perform public.prepare_admin_order_notification(new.id);

    end if;


    return new;

end;
$$;


ALTER FUNCTION "public"."trigger_order_notifications"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_delivery_status"("p_delivery_id" "uuid", "p_new_status" "public"."delivery_status", "p_note" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$

declare
    v_delivery record;
    v_order record;
    v_old_status delivery_status;
    v_order_status order_status;
begin
    PERFORM public.assert_delivery_status_caller($1);

    -- ========================================================
    -- 1. Vérifier la livraison
    -- ========================================================

    select
        d.id,
        d.order_id,
        d.driver_id,
        d.status
    into v_delivery
    from public.deliveries d
    where d.id = p_delivery_id
    for update;

    if not found then
        raise exception 'Livraison introuvable';
    end if;

    v_old_status := v_delivery.status;


    -- ========================================================
    -- 2. Empêcher une modification inutile
    -- ========================================================

    if v_old_status = p_new_status then
        return jsonb_build_object(
            'success', true,
            'message', 'La livraison possède déjà ce statut',
            'delivery_id', p_delivery_id,
            'status', p_new_status
        );
    end if;


    -- ========================================================
    -- 3. Vérifier les transitions autorisées
    -- ========================================================

    if not (
        (v_old_status = 'pending'
            and p_new_status = 'accepted')

        or

        (v_old_status = 'accepted'
            and p_new_status = 'picked_up')

        or

        (v_old_status = 'picked_up'
            and p_new_status = 'out_for_delivery')

        or

        (v_old_status = 'out_for_delivery'
            and p_new_status = 'delivered')

        or

        (v_old_status = 'pending'
            and p_new_status = 'cancelled')

        or

        (v_old_status = 'accepted'
            and p_new_status = 'cancelled')

        or

        (v_old_status = 'picked_up'
            and p_new_status = 'failed')

        or

        (v_old_status = 'out_for_delivery'
            and p_new_status = 'failed')

        or

        (v_old_status = 'failed'
            and p_new_status = 'pending')
    ) then

        raise exception
            'Transition de livraison interdite : % → %',
            v_old_status,
            p_new_status;

    end if;


    -- ========================================================
    -- 4. Mise à jour de la livraison
    -- ========================================================

    update public.deliveries
    set
        status = p_new_status,

        accepted_at =
            case
                when p_new_status = 'accepted'
                then coalesce(accepted_at, now())
                else accepted_at
            end,

        picked_up_at =
            case
                when p_new_status = 'picked_up'
                then coalesce(picked_up_at, now())
                else picked_up_at
            end,

        out_for_delivery_at =
            case
                when p_new_status = 'out_for_delivery'
                then coalesce(out_for_delivery_at, now())
                else out_for_delivery_at
            end,

        delivered_at =
            case
                when p_new_status = 'delivered'
                then coalesce(delivered_at, now())
                else delivered_at
            end,

        delivery_notes =
            case
                when p_note is not null
                then p_note
                else delivery_notes
            end,

        updated_at = now()

    where id = p_delivery_id;


    -- ========================================================
    -- 5. Récupérer la commande
    -- ========================================================

    select
        o.id,
        o.order_number,
        o.status
    into v_order
    from public.orders o
    where o.id = v_delivery.order_id
    for update;

    if not found then
        raise exception 'Commande associée introuvable';
    end if;


    v_order_status := v_order.status;


    -- ========================================================
    -- 6. Synchroniser le statut de la commande
    -- ========================================================

    if p_new_status = 'accepted' then

        if v_order_status = 'ready_for_delivery' then

            update public.orders
            set
                status = 'assigned_to_driver',
                updated_at = now()
            where id = v_order.id;

        end if;


    elsif p_new_status = 'out_for_delivery' then

        update public.orders
        set
            status = 'out_for_delivery',
            updated_at = now()
        where id = v_order.id;


    elsif p_new_status = 'delivered' then

        update public.orders
        set
            status = 'delivered',
            updated_at = now()
        where id = v_order.id;


    elsif p_new_status = 'cancelled' then

        update public.orders
        set
            status = 'cancelled',
            updated_at = now()
        where id = v_order.id;


    elsif p_new_status = 'failed' then

        update public.orders
        set
            status = 'failed',
            updated_at = now()
        where id = v_order.id;

    end if;


    -- ========================================================
    -- 7. Retour
    -- ========================================================

    return jsonb_build_object(

        'success', true,

        'delivery_id',
            p_delivery_id,

        'order_id',
            v_delivery.order_id,

        'old_status',
            v_old_status,

        'new_status',
            p_new_status,

        'order_status',
            (
                select status
                from public.orders
                where id = v_delivery.order_id
            ),

        'message',
            'Statut de livraison mis à jour avec succès'

    );


exception

    when others then

        raise exception
            'Erreur mise à jour livraison : %',
            sqlerrm;

end;

$_$;


ALTER FUNCTION "public"."update_delivery_status"("p_delivery_id" "uuid", "p_new_status" "public"."delivery_status", "p_note" "text") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."ai_providers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "provider_name" "text" NOT NULL,
    "provider_type" "text" NOT NULL,
    "tier" "text" DEFAULT 'standard'::"text" NOT NULL,
    "is_active" boolean DEFAULT true,
    "config" "jsonb",
    "rate_limit_per_minute" integer DEFAULT 60,
    "rate_limit_per_day" integer DEFAULT 1000,
    "cost_per_unit" real DEFAULT 0,
    "unit_label" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_providers_provider_type_check" CHECK (("provider_type" = ANY (ARRAY['text'::"text", 'image'::"text", 'voice'::"text", 'music'::"text", 'video'::"text"]))),
    CONSTRAINT "ai_providers_tier_check" CHECK (("tier" = ANY (ARRAY['cheap'::"text", 'standard'::"text", 'premium'::"text"])))
);


ALTER TABLE "public"."ai_providers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "image_url" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."content_concepts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "concept_type" "text" NOT NULL,
    "hook" "text",
    "angle" "text",
    "script" "text",
    "visual_direction" "text",
    "voice_direction" "text",
    "cta" "text",
    "caption" "text",
    "hashtags" "text"[],
    "duration_seconds" integer,
    "platform" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "content_concepts_concept_type_check" CHECK (("concept_type" = ANY (ARRAY['ugc'::"text", 'product_showcase'::"text", 'lifestyle'::"text", 'problem_solution'::"text", 'before_after'::"text", 'three_ways'::"text", 'product_details'::"text", 'storytelling'::"text", 'promotional'::"text", 'premium_commercial'::"text"]))),
    CONSTRAINT "content_concepts_platform_check" CHECK (("platform" = ANY (ARRAY['tiktok'::"text", 'instagram'::"text", 'facebook'::"text", 'youtube'::"text", 'all'::"text"]))),
    CONSTRAINT "content_concepts_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'approved'::"text", 'rejected'::"text", 'generating'::"text", 'generated'::"text"])))
);


ALTER TABLE "public"."content_concepts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."content_projects" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "vendor_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "product_truth" "jsonb",
    "analysis" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "content_projects_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'analyzing'::"text", 'analyzed'::"text", 'generating'::"text", 'ready'::"text", 'active'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."content_projects" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."content_queue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "concept_id" "uuid",
    "platform" "text" NOT NULL,
    "media_asset_id" "uuid",
    "caption" "text",
    "hashtags" "text"[],
    "scheduled_at" timestamp with time zone,
    "published_at" timestamp with time zone,
    "platform_post_id" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "error_message" "text",
    "retry_count" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "content_queue_platform_check" CHECK (("platform" = ANY (ARRAY['tiktok'::"text", 'instagram'::"text", 'facebook'::"text", 'youtube'::"text"]))),
    CONSTRAINT "content_queue_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'ready'::"text", 'scheduled'::"text", 'publishing'::"text", 'published'::"text", 'failed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."content_queue" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."deliveries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "driver_id" "uuid",
    "status" "public"."delivery_status" DEFAULT 'pending'::"public"."delivery_status" NOT NULL,
    "accepted_at" timestamp with time zone,
    "picked_up_at" timestamp with time zone,
    "out_for_delivery_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "customer_confirmed_at" timestamp with time zone,
    "delivery_notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."deliveries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."delivery_zones" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "country" "text" DEFAULT 'BJ'::"text" NOT NULL,
    "city" "text" NOT NULL,
    "zone_name" "text" NOT NULL,
    "delivery_fee" numeric(12,2) DEFAULT 0 NOT NULL,
    "is_available" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "city_normalized" "text" GENERATED ALWAYS AS ("translate"("lower"("city"), 'àâäáãéèêëìíîïòóôõöúùûüç'::"text", 'aaaaaeeeeiiiiooooouuuuc'::"text")) STORED,
    "city_name_normalized" "text" GENERATED ALWAYS AS ("translate"("lower"("regexp_replace"("btrim"("city"), '\s+'::"text", ' '::"text", 'g'::"text")), 'àâäáãéèêëìíîïòóôõöúùûüç'::"text", 'aaaaaeeeeiiiiooooouuuuc'::"text")) STORED,
    "zone_name_normalized" "text" GENERATED ALWAYS AS ("translate"("lower"("regexp_replace"("btrim"("zone_name"), '\s+'::"text", ' '::"text", 'g'::"text")), 'àâäáãéèêëìíîïòóôõöúùûüç'::"text", 'aaaaaeeeeiiiiooooouuuuc'::"text")) STORED,
    CONSTRAINT "delivery_zones_delivery_fee_check" CHECK (("delivery_fee" >= (0)::numeric))
);


ALTER TABLE "public"."delivery_zones" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."drivers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid",
    "full_name" "text" NOT NULL,
    "phone" "text" NOT NULL,
    "whatsapp_number" "text",
    "city" "text" DEFAULT 'Cotonou'::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "drivers_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text", 'suspended'::"text"])))
);


ALTER TABLE "public"."drivers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."generation_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "job_type" "text" NOT NULL,
    "entity_type" "text" NOT NULL,
    "entity_id" "uuid" NOT NULL,
    "provider" "text",
    "model" "text",
    "priority" "text" DEFAULT 'standard'::"text",
    "status" "text" DEFAULT 'queued'::"text" NOT NULL,
    "input_data" "jsonb",
    "output_data" "jsonb",
    "error_message" "text",
    "idempotency_key" "text",
    "attempts" integer DEFAULT 0,
    "max_attempts" integer DEFAULT 3,
    "next_retry_at" timestamp with time zone,
    "started_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "generation_jobs_entity_type_check" CHECK (("entity_type" = ANY (ARRAY['project'::"text", 'concept'::"text", 'script'::"text", 'media_asset'::"text"]))),
    CONSTRAINT "generation_jobs_job_type_check" CHECK (("job_type" = ANY (ARRAY['text'::"text", 'image'::"text", 'voice'::"text", 'music'::"text", 'video'::"text", 'subtitle'::"text", 'assembly'::"text", 'qa'::"text"]))),
    CONSTRAINT "generation_jobs_priority_check" CHECK (("priority" = ANY (ARRAY['cheap'::"text", 'standard'::"text", 'premium'::"text"]))),
    CONSTRAINT "generation_jobs_status_check" CHECK (("status" = ANY (ARRAY['queued'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."generation_jobs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."idempotency_keys" (
    "idempotency_key" "text" NOT NULL,
    "requester_type" "text" NOT NULL,
    "requester_id" "text" NOT NULL,
    "request_hash" "text" NOT NULL,
    "request_method" "text" NOT NULL,
    "request_path" "text" NOT NULL,
    "response_status" integer,
    "response_body" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '24:00:00'::interval) NOT NULL,
    "processed_at" timestamp with time zone,
    CONSTRAINT "idempotency_keys_requester_type_check" CHECK (("requester_type" = ANY (ARRAY['admin'::"text", 'webhook'::"text", 'customer'::"text", 'system'::"text"])))
);


ALTER TABLE "public"."idempotency_keys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."media_assets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "concept_id" "uuid",
    "asset_type" "text" NOT NULL,
    "storage_path" "text" NOT NULL,
    "file_size_bytes" bigint,
    "mime_type" "text",
    "width" integer,
    "height" integer,
    "duration_seconds" real,
    "provider" "text",
    "model" "text",
    "prompt" "text",
    "metadata" "jsonb",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "media_assets_asset_type_check" CHECK (("asset_type" = ANY (ARRAY['image'::"text", 'video'::"text", 'audio'::"text", 'subtitle'::"text", 'music'::"text"]))),
    CONSTRAINT "media_assets_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'generating'::"text", 'generated'::"text", 'failed'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."media_assets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid",
    "recipient_profile_id" "uuid",
    "recipient_vendor_id" "uuid",
    "recipient_driver_id" "uuid",
    "channel" "public"."notification_channel" NOT NULL,
    "notification_type" "text" NOT NULL,
    "recipient_phone" "text",
    "message" "text" NOT NULL,
    "status" "public"."notification_status" DEFAULT 'pending'::"public"."notification_status" NOT NULL,
    "provider_message_id" "text",
    "error_message" "text",
    "sent_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "next_retry_at" timestamp with time zone,
    "is_read" boolean DEFAULT false NOT NULL,
    "is_processed" boolean DEFAULT false NOT NULL,
    "processed_at" timestamp with time zone,
    "processed_by" "uuid"
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."order_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "product_id" "uuid",
    "vendor_id" "uuid",
    "product_name" "text" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "unit_price" numeric(12,2) NOT NULL,
    "line_total" numeric(12,2) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "deposit_rate_snapshot" numeric(5,2),
    "deposit_amount_snapshot" numeric(12,2),
    "remaining_amount_snapshot" numeric(12,2),
    "supplier_price_snapshot" numeric(12,2),
    "logistics_fee_snapshot" numeric(12,2),
    "additional_fees_snapshot" numeric(12,2),
    "commercial_margin_snapshot" numeric(12,2),
    "line_cost_snapshot" numeric(12,2),
    CONSTRAINT "order_items_line_total_check" CHECK (("line_total" >= (0)::numeric)),
    CONSTRAINT "order_items_quantity_check" CHECK (("quantity" > 0)),
    CONSTRAINT "order_items_total_check" CHECK (("line_total" = ("unit_price" * ("quantity")::numeric))),
    CONSTRAINT "order_items_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);


ALTER TABLE "public"."order_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."order_status_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "old_status" "public"."order_status",
    "new_status" "public"."order_status" NOT NULL,
    "changed_by" "uuid",
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."order_status_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" "text" NOT NULL,
    "customer_id" "uuid",
    "customer_name" "text" NOT NULL,
    "customer_phone" "text" NOT NULL,
    "customer_whatsapp" "text",
    "delivery_address" "text",
    "delivery_city" "text" DEFAULT 'Cotonou'::"text",
    "delivery_zone_id" "uuid",
    "delivery_required" boolean DEFAULT true NOT NULL,
    "subtotal" numeric(12,2) DEFAULT 0 NOT NULL,
    "delivery_fee" numeric(12,2) DEFAULT 0 NOT NULL,
    "total_amount" numeric(12,2) DEFAULT 0 NOT NULL,
    "deposit_amount" numeric(12,2) DEFAULT 0 NOT NULL,
    "delivery_balance" numeric(12,2) DEFAULT 0 NOT NULL,
    "status" "public"."order_status" DEFAULT 'pending_payment'::"public"."order_status" NOT NULL,
    "customer_notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tracking_token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "customer_email" "text",
    "receipt_number" "text",
    "vendor_id" "uuid",
    "payment_model" "text" DEFAULT 'deposit'::"text" NOT NULL,
    "supplier_status" "text" DEFAULT 'not_required'::"text" NOT NULL,
    "supplier_paid_amount" numeric(12,2),
    "supplier_paid_at" timestamp with time zone,
    "supplier_payment_method" "text",
    "supplier_payment_reference" "text",
    "supplier_payment_proof_url" "text",
    "supplier_payment_declared" boolean DEFAULT false NOT NULL,
    "supplier_transmitted_at" timestamp with time zone,
    "supplier_preparation_status" "text",
    "shipped_at" timestamp with time zone,
    "carrier" "text",
    "tracking_number" "text",
    "delivered_at" timestamp with time zone,
    "country" "text",
    "reserved_until" timestamp with time zone,
    "stock_restored_at" timestamp with time zone,
    CONSTRAINT "orders_delivery_balance_check" CHECK (("delivery_balance" >= (0)::numeric)),
    CONSTRAINT "orders_delivery_fee_check" CHECK (("delivery_fee" >= (0)::numeric)),
    CONSTRAINT "orders_deposit_amount_check" CHECK (("deposit_amount" >= (0)::numeric)),
    CONSTRAINT "orders_subtotal_check" CHECK (("subtotal" >= (0)::numeric)),
    CONSTRAINT "orders_total_amount_check" CHECK (("total_amount" >= (0)::numeric)),
    CONSTRAINT "orders_total_split_check" CHECK (("total_amount" = ("deposit_amount" + "delivery_balance")))
);


ALTER TABLE "public"."orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "payment_type" "public"."payment_type" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "currency" "text" DEFAULT 'XOF'::"text" NOT NULL,
    "status" "public"."payment_status" DEFAULT 'pending'::"public"."payment_status" NOT NULL,
    "payment_method" "text",
    "transaction_reference" "text",
    "paid_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "payment_url" "text",
    "provider_transaction_id" "text",
    "country" "text",
    "webhook_received_at" timestamp with time zone,
    "verified_at" timestamp with time zone,
    "failure_reason" "text",
    "provider" "text" DEFAULT 'mock'::"text" NOT NULL,
    CONSTRAINT "payments_amount_check" CHECK (("amount" >= (0)::numeric))
);


ALTER TABLE "public"."payments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."platform_accounts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "platform" "text" NOT NULL,
    "account_name" "text" NOT NULL,
    "account_id" "text" NOT NULL,
    "access_token" "text",
    "refresh_token" "text",
    "token_expires_at" timestamp with time zone,
    "scope" "text",
    "is_active" boolean DEFAULT true,
    "last_used_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "platform_accounts_platform_check" CHECK (("platform" = ANY (ARRAY['tiktok'::"text", 'instagram'::"text", 'facebook'::"text", 'youtube'::"text"])))
);


ALTER TABLE "public"."platform_accounts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."product_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "image_url" "text" NOT NULL,
    "alt_text" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_primary" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "media_type" "text" DEFAULT 'image'::"text" NOT NULL,
    CONSTRAINT "product_images_media_type_check" CHECK (("media_type" = ANY (ARRAY['image'::"text", 'video'::"text"])))
);


ALTER TABLE "public"."product_images" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "vendor_id" "uuid" NOT NULL,
    "category_id" "uuid",
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "supplier_price" numeric(12,2) NOT NULL,
    "selling_price" numeric(12,2) NOT NULL,
    "deposit_amount" numeric(12,2) NOT NULL,
    "remaining_amount" numeric(12,2) NOT NULL,
    "stock" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "deposit_rate" numeric(5,2) DEFAULT 50 NOT NULL,
    "deleted_at" timestamp with time zone,
    "logistics_fee" numeric(12,2) DEFAULT 0 NOT NULL,
    "additional_fees" numeric(12,2) DEFAULT 0 NOT NULL,
    "commercial_margin" numeric(12,2) DEFAULT 0 NOT NULL,
    CONSTRAINT "products_deposit_amount_check" CHECK (("deposit_amount" >= (0)::numeric)),
    CONSTRAINT "products_deposit_rate_check" CHECK ((("deposit_rate" >= (0)::numeric) AND ("deposit_rate" <= (100)::numeric))),
    CONSTRAINT "products_price_split_check" CHECK (("selling_price" = ("deposit_amount" + "remaining_amount"))),
    CONSTRAINT "products_remaining_amount_check" CHECK (("remaining_amount" >= (0)::numeric)),
    CONSTRAINT "products_selling_price_check" CHECK (("selling_price" >= (0)::numeric)),
    CONSTRAINT "products_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'active'::"text", 'inactive'::"text", 'out_of_stock'::"text"]))),
    CONSTRAINT "products_stock_check" CHECK (("stock" >= 0)),
    CONSTRAINT "products_supplier_price_check" CHECK (("supplier_price" >= (0)::numeric))
);


ALTER TABLE "public"."products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text",
    "phone" "text",
    "whatsapp_number" "text",
    "role" "public"."app_role" DEFAULT 'customer'::"public"."app_role" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."publishing_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "queue_id" "uuid",
    "platform" "text" NOT NULL,
    "action" "text" NOT NULL,
    "status" "text" NOT NULL,
    "platform_response" "jsonb",
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."publishing_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."scripts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "concept_id" "uuid" NOT NULL,
    "voiceover_text" "text" NOT NULL,
    "voice_gender" "text",
    "voice_accent" "text" DEFAULT 'français'::"text",
    "voice_speed" real DEFAULT 1.0,
    "estimated_duration_seconds" real,
    "audio_url" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "scripts_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'generating'::"text", 'generated'::"text", 'failed'::"text"]))),
    CONSTRAINT "scripts_voice_gender_check" CHECK (("voice_gender" = ANY (ARRAY['male'::"text", 'female'::"text"])))
);


ALTER TABLE "public"."scripts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."system_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "category" "text" DEFAULT 'general'::"text" NOT NULL,
    "key" "text" NOT NULL,
    "value" "jsonb" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "system_settings_category_check" CHECK (("category" = ANY (ARRAY['general'::"text", 'brand'::"text", 'posting'::"text", 'budget'::"text", 'autopilot'::"text"])))
);


ALTER TABLE "public"."system_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."usage_records" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "provider" "text" NOT NULL,
    "job_id" "uuid",
    "operation_type" "text" NOT NULL,
    "units_used" integer DEFAULT 1,
    "cost" real DEFAULT 0,
    "metadata" "jsonb",
    "recorded_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."usage_records" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."vendors" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid",
    "name" "text" NOT NULL,
    "phone" "text",
    "whatsapp_number" "text",
    "email" "text",
    "address" "text",
    "city" "text" DEFAULT 'Cotonou'::"text" NOT NULL,
    "country" "text" DEFAULT 'BJ'::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "vendors_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text", 'suspended'::"text"])))
);


ALTER TABLE "public"."vendors" OWNER TO "postgres";


ALTER TABLE ONLY "public"."ai_providers"
    ADD CONSTRAINT "ai_providers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_providers"
    ADD CONSTRAINT "ai_providers_provider_name_key" UNIQUE ("provider_name");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."content_concepts"
    ADD CONSTRAINT "content_concepts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."content_projects"
    ADD CONSTRAINT "content_projects_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."content_projects"
    ADD CONSTRAINT "content_projects_product_id_key" UNIQUE ("product_id");



ALTER TABLE ONLY "public"."content_queue"
    ADD CONSTRAINT "content_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."deliveries"
    ADD CONSTRAINT "deliveries_order_id_key" UNIQUE ("order_id");



ALTER TABLE ONLY "public"."deliveries"
    ADD CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."delivery_zones"
    ADD CONSTRAINT "delivery_zones_country_city_zone_name_key" UNIQUE ("country", "city", "zone_name");



ALTER TABLE ONLY "public"."delivery_zones"
    ADD CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."drivers"
    ADD CONSTRAINT "drivers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."drivers"
    ADD CONSTRAINT "drivers_profile_id_key" UNIQUE ("profile_id");



ALTER TABLE ONLY "public"."generation_jobs"
    ADD CONSTRAINT "generation_jobs_idempotency_key_key" UNIQUE ("idempotency_key");



ALTER TABLE ONLY "public"."generation_jobs"
    ADD CONSTRAINT "generation_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."idempotency_keys"
    ADD CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("idempotency_key");



ALTER TABLE ONLY "public"."media_assets"
    ADD CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_status_history"
    ADD CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_order_number_key" UNIQUE ("order_number");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_tracking_token_unique" UNIQUE ("tracking_token");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_transaction_reference_key" UNIQUE ("transaction_reference");



ALTER TABLE ONLY "public"."platform_accounts"
    ADD CONSTRAINT "platform_accounts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."publishing_history"
    ADD CONSTRAINT "publishing_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."scripts"
    ADD CONSTRAINT "scripts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."system_settings"
    ADD CONSTRAINT "system_settings_category_key_key" UNIQUE ("category", "key");



ALTER TABLE ONLY "public"."system_settings"
    ADD CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."usage_records"
    ADD CONSTRAINT "usage_records_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."vendors"
    ADD CONSTRAINT "vendors_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."vendors"
    ADD CONSTRAINT "vendors_profile_id_key" UNIQUE ("profile_id");



CREATE INDEX "idx_content_concepts_project" ON "public"."content_concepts" USING "btree" ("project_id");



CREATE INDEX "idx_content_concepts_status" ON "public"."content_concepts" USING "btree" ("status");



CREATE INDEX "idx_content_concepts_type" ON "public"."content_concepts" USING "btree" ("concept_type");



CREATE INDEX "idx_content_projects_product" ON "public"."content_projects" USING "btree" ("product_id");



CREATE INDEX "idx_content_projects_status" ON "public"."content_projects" USING "btree" ("status");



CREATE INDEX "idx_content_queue_platform" ON "public"."content_queue" USING "btree" ("platform");



CREATE INDEX "idx_content_queue_scheduled" ON "public"."content_queue" USING "btree" ("scheduled_at");



CREATE INDEX "idx_content_queue_status" ON "public"."content_queue" USING "btree" ("status");



CREATE INDEX "idx_deliveries_driver_id" ON "public"."deliveries" USING "btree" ("driver_id");



CREATE INDEX "idx_deliveries_status" ON "public"."deliveries" USING "btree" ("status");



CREATE INDEX "idx_delivery_zones_city" ON "public"."delivery_zones" USING "btree" ("city");



CREATE INDEX "idx_delivery_zones_city_normalized" ON "public"."delivery_zones" USING "btree" ("city_normalized");



CREATE INDEX "idx_generation_jobs_entity" ON "public"."generation_jobs" USING "btree" ("entity_type", "entity_id");



CREATE INDEX "idx_generation_jobs_idempotency" ON "public"."generation_jobs" USING "btree" ("idempotency_key");



CREATE INDEX "idx_generation_jobs_status" ON "public"."generation_jobs" USING "btree" ("status");



CREATE INDEX "idx_generation_jobs_type" ON "public"."generation_jobs" USING "btree" ("job_type");



CREATE INDEX "idx_idempotency_keys_expires_at" ON "public"."idempotency_keys" USING "btree" ("expires_at");



CREATE INDEX "idx_idempotency_keys_requester" ON "public"."idempotency_keys" USING "btree" ("requester_type", "requester_id");



CREATE INDEX "idx_media_assets_concept" ON "public"."media_assets" USING "btree" ("concept_id");



CREATE INDEX "idx_media_assets_project" ON "public"."media_assets" USING "btree" ("project_id");



CREATE INDEX "idx_media_assets_status" ON "public"."media_assets" USING "btree" ("status");



CREATE INDEX "idx_media_assets_type" ON "public"."media_assets" USING "btree" ("asset_type");



CREATE INDEX "idx_notifications_created_at" ON "public"."notifications" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_notifications_dispatch" ON "public"."notifications" USING "btree" ("status", "channel", "next_retry_at") WHERE ("status" = ANY (ARRAY['pending'::"public"."notification_status", 'sending'::"public"."notification_status"]));



CREATE INDEX "idx_notifications_driver_id" ON "public"."notifications" USING "btree" ("recipient_driver_id");



CREATE UNIQUE INDEX "idx_notifications_order_admin_type_unique" ON "public"."notifications" USING "btree" ("order_id", "notification_type") WHERE (("recipient_vendor_id" IS NULL) AND ("recipient_driver_id" IS NULL) AND ("recipient_profile_id" IS NOT NULL));



CREATE UNIQUE INDEX "idx_notifications_order_customer_type_unique" ON "public"."notifications" USING "btree" ("order_id", "notification_type") WHERE (("recipient_profile_id" IS NULL) AND ("recipient_vendor_id" IS NULL) AND ("recipient_driver_id" IS NULL) AND ("recipient_phone" IS NOT NULL));



CREATE INDEX "idx_notifications_order_id" ON "public"."notifications" USING "btree" ("order_id");



CREATE UNIQUE INDEX "idx_notifications_order_vendor_type_unique" ON "public"."notifications" USING "btree" ("order_id", "recipient_vendor_id", "notification_type") WHERE ("recipient_vendor_id" IS NOT NULL);



CREATE INDEX "idx_notifications_paid_admin_unprocessed" ON "public"."notifications" USING "btree" ("order_id", "notification_type", "is_processed", "created_at") WHERE (("notification_type" = 'new_order_admin'::"text") AND ("is_processed" = false));



CREATE INDEX "idx_notifications_status" ON "public"."notifications" USING "btree" ("status");



CREATE INDEX "idx_notifications_vendor_id" ON "public"."notifications" USING "btree" ("recipient_vendor_id");



CREATE INDEX "idx_order_items_order_id" ON "public"."order_items" USING "btree" ("order_id");



CREATE INDEX "idx_order_items_product_id" ON "public"."order_items" USING "btree" ("product_id");



CREATE INDEX "idx_order_items_vendor_id" ON "public"."order_items" USING "btree" ("vendor_id");



CREATE INDEX "idx_order_status_history_order_id" ON "public"."order_status_history" USING "btree" ("order_id");



CREATE INDEX "idx_orders_created_at" ON "public"."orders" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_orders_customer_id" ON "public"."orders" USING "btree" ("customer_id");



CREATE INDEX "idx_orders_paid_supplier_status" ON "public"."orders" USING "btree" ("status", "supplier_status");



CREATE UNIQUE INDEX "idx_orders_receipt_number" ON "public"."orders" USING "btree" ("receipt_number") WHERE ("receipt_number" IS NOT NULL);



CREATE INDEX "idx_orders_status" ON "public"."orders" USING "btree" ("status");



CREATE UNIQUE INDEX "idx_orders_tracking_token" ON "public"."orders" USING "btree" ("tracking_token");



CREATE INDEX "idx_payments_order_id" ON "public"."payments" USING "btree" ("order_id");



CREATE INDEX "idx_payments_provider_transaction_id" ON "public"."payments" USING "btree" ("provider_transaction_id");



CREATE UNIQUE INDEX "idx_payments_provider_transaction_unique" ON "public"."payments" USING "btree" ("provider", "provider_transaction_id") WHERE (("provider" IS NOT NULL) AND ("provider_transaction_id" IS NOT NULL));



CREATE INDEX "idx_payments_status" ON "public"."payments" USING "btree" ("status");



CREATE INDEX "idx_platform_accounts_platform" ON "public"."platform_accounts" USING "btree" ("platform");



CREATE INDEX "idx_product_images_product_id" ON "public"."product_images" USING "btree" ("product_id");



CREATE INDEX "idx_products_category_id" ON "public"."products" USING "btree" ("category_id");



CREATE INDEX "idx_products_deleted_at" ON "public"."products" USING "btree" ("deleted_at") WHERE ("deleted_at" IS NOT NULL);



CREATE INDEX "idx_products_slug" ON "public"."products" USING "btree" ("slug");



CREATE INDEX "idx_products_status" ON "public"."products" USING "btree" ("status");



CREATE INDEX "idx_products_vendor_id" ON "public"."products" USING "btree" ("vendor_id");



CREATE INDEX "idx_publishing_history_date" ON "public"."publishing_history" USING "btree" ("created_at");



CREATE INDEX "idx_publishing_history_platform" ON "public"."publishing_history" USING "btree" ("platform");



CREATE INDEX "idx_scripts_concept" ON "public"."scripts" USING "btree" ("concept_id");



CREATE INDEX "idx_usage_records_date" ON "public"."usage_records" USING "btree" ("recorded_at");



CREATE INDEX "idx_usage_records_provider" ON "public"."usage_records" USING "btree" ("provider");



CREATE INDEX "idx_vendors_profile_id" ON "public"."vendors" USING "btree" ("profile_id");



CREATE INDEX "idx_vendors_status" ON "public"."vendors" USING "btree" ("status");



CREATE INDEX "orders_pending_reservation_idx" ON "public"."orders" USING "btree" ("reserved_until") WHERE ("status" = 'pending_payment'::"public"."order_status");



CREATE UNIQUE INDEX "uq_delivery_zones_country_city_zone" ON "public"."delivery_zones" USING "btree" ("country", "city", "zone_name");



CREATE UNIQUE INDEX "uq_delivery_zones_country_city_zone_normalized" ON "public"."delivery_zones" USING "btree" ("country", "city_name_normalized", "zone_name_normalized");



CREATE OR REPLACE TRIGGER "trg_create_delivery_when_ready" AFTER UPDATE OF "status" ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."create_delivery_when_ready"();



CREATE OR REPLACE TRIGGER "trg_profiles_role_guard" BEFORE INSERT OR UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_profiles_role_guard"();



ALTER TABLE ONLY "public"."content_concepts"
    ADD CONSTRAINT "content_concepts_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."content_projects"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."content_projects"
    ADD CONSTRAINT "content_projects_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."content_projects"
    ADD CONSTRAINT "content_projects_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."content_queue"
    ADD CONSTRAINT "content_queue_concept_id_fkey" FOREIGN KEY ("concept_id") REFERENCES "public"."content_concepts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."content_queue"
    ADD CONSTRAINT "content_queue_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."content_queue"
    ADD CONSTRAINT "content_queue_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."content_projects"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."deliveries"
    ADD CONSTRAINT "deliveries_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."deliveries"
    ADD CONSTRAINT "deliveries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."drivers"
    ADD CONSTRAINT "drivers_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."media_assets"
    ADD CONSTRAINT "media_assets_concept_id_fkey" FOREIGN KEY ("concept_id") REFERENCES "public"."content_concepts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."media_assets"
    ADD CONSTRAINT "media_assets_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."content_projects"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_recipient_driver_id_fkey" FOREIGN KEY ("recipient_driver_id") REFERENCES "public"."drivers"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_recipient_profile_id_fkey" FOREIGN KEY ("recipient_profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_recipient_vendor_id_fkey" FOREIGN KEY ("recipient_vendor_id") REFERENCES "public"."vendors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_items"
    ADD CONSTRAINT "order_items_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_status_history"
    ADD CONSTRAINT "order_status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_status_history"
    ADD CONSTRAINT "order_status_history_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_delivery_zone_id_fkey" FOREIGN KEY ("delivery_zone_id") REFERENCES "public"."delivery_zones"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."publishing_history"
    ADD CONSTRAINT "publishing_history_queue_id_fkey" FOREIGN KEY ("queue_id") REFERENCES "public"."content_queue"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."scripts"
    ADD CONSTRAINT "scripts_concept_id_fkey" FOREIGN KEY ("concept_id") REFERENCES "public"."content_concepts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."usage_records"
    ADD CONSTRAINT "usage_records_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."generation_jobs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."vendors"
    ADD CONSTRAINT "vendors_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



CREATE POLICY "admin_all_ai_providers" ON "public"."ai_providers" USING ("public"."is_admin"());



CREATE POLICY "admin_all_content_concepts" ON "public"."content_concepts" USING ("public"."is_admin"());



CREATE POLICY "admin_all_content_projects" ON "public"."content_projects" USING ("public"."is_admin"());



CREATE POLICY "admin_all_content_queue" ON "public"."content_queue" USING ("public"."is_admin"());



CREATE POLICY "admin_all_generation_jobs" ON "public"."generation_jobs" USING ("public"."is_admin"());



CREATE POLICY "admin_all_media_assets" ON "public"."media_assets" USING ("public"."is_admin"());



CREATE POLICY "admin_all_platform_accounts" ON "public"."platform_accounts" USING ("public"."is_admin"());



CREATE POLICY "admin_all_publishing_history" ON "public"."publishing_history" USING ("public"."is_admin"());



CREATE POLICY "admin_all_scripts" ON "public"."scripts" USING ("public"."is_admin"());



CREATE POLICY "admin_all_system_settings" ON "public"."system_settings" USING ("public"."is_admin"());



CREATE POLICY "admin_all_usage_records" ON "public"."usage_records" USING ("public"."is_admin"());



ALTER TABLE "public"."ai_providers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "categories_admin_all" ON "public"."categories" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "categories_public_read" ON "public"."categories" FOR SELECT TO "authenticated", "anon" USING (("is_active" = true));



ALTER TABLE "public"."content_concepts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."content_projects" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."content_queue" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."deliveries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "deliveries_admin_all" ON "public"."deliveries" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "deliveries_driver_read" ON "public"."deliveries" FOR SELECT TO "authenticated" USING (("driver_id" IN ( SELECT "d"."id"
   FROM "public"."drivers" "d"
  WHERE ("d"."profile_id" = "auth"."uid"()))));



CREATE POLICY "deliveries_driver_update" ON "public"."deliveries" FOR UPDATE TO "authenticated" USING (("driver_id" IN ( SELECT "d"."id"
   FROM "public"."drivers" "d"
  WHERE ("d"."profile_id" = "auth"."uid"())))) WITH CHECK (("driver_id" IN ( SELECT "d"."id"
   FROM "public"."drivers" "d"
  WHERE ("d"."profile_id" = "auth"."uid"()))));



ALTER TABLE "public"."delivery_zones" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "delivery_zones_admin_all" ON "public"."delivery_zones" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "delivery_zones_public_read" ON "public"."delivery_zones" FOR SELECT TO "authenticated", "anon" USING (("is_available" = true));



ALTER TABLE "public"."drivers" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "drivers_admin_all" ON "public"."drivers" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "drivers_own_read" ON "public"."drivers" FOR SELECT TO "authenticated" USING ((("profile_id" = "auth"."uid"()) OR "public"."is_admin"()));



ALTER TABLE "public"."generation_jobs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "idempotency_admin_all" ON "public"."idempotency_keys" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



ALTER TABLE "public"."idempotency_keys" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."media_assets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications_admin_all" ON "public"."notifications" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "notifications_customer_read" ON "public"."notifications" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."orders" "o"
  WHERE (("o"."id" = "notifications"."order_id") AND ("o"."customer_id" = "auth"."uid"())))));



CREATE POLICY "notifications_driver_read" ON "public"."notifications" FOR SELECT TO "authenticated" USING (("recipient_driver_id" IN ( SELECT "d"."id"
   FROM "public"."drivers" "d"
  WHERE ("d"."profile_id" = "auth"."uid"()))));



CREATE POLICY "notifications_vendor_read" ON "public"."notifications" FOR SELECT TO "authenticated" USING (("recipient_vendor_id" = "public"."get_my_vendor_id"()));



CREATE POLICY "order_history_admin_all" ON "public"."order_status_history" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "order_history_customer_read" ON "public"."order_status_history" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."orders" "o"
  WHERE (("o"."id" = "order_status_history"."order_id") AND ("o"."customer_id" = "auth"."uid"())))));



CREATE POLICY "order_history_vendor_read" ON "public"."order_status_history" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."order_items" "oi"
  WHERE (("oi"."order_id" = "order_status_history"."order_id") AND ("oi"."vendor_id" = "public"."get_my_vendor_id"())))));



ALTER TABLE "public"."order_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "order_items_admin_all" ON "public"."order_items" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "order_items_customer_read" ON "public"."order_items" FOR SELECT USING ("public"."is_customer_of_order"("order_id"));



CREATE POLICY "order_items_vendor_read" ON "public"."order_items" FOR SELECT TO "authenticated" USING (("vendor_id" = "public"."get_my_vendor_id"()));



ALTER TABLE "public"."order_status_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "orders_admin_all" ON "public"."orders" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "orders_customer_read" ON "public"."orders" FOR SELECT TO "authenticated" USING (("customer_id" = "auth"."uid"()));



CREATE POLICY "orders_vendor_read" ON "public"."orders" FOR SELECT TO "authenticated" USING ((("vendor_id" = "public"."get_my_vendor_id"()) OR "public"."order_has_vendor_items"("id", "public"."get_my_vendor_id"())));



ALTER TABLE "public"."payments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "payments_admin_all" ON "public"."payments" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "payments_customer_read" ON "public"."payments" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."orders" "o"
  WHERE (("o"."id" = "payments"."order_id") AND ("o"."customer_id" = "auth"."uid"())))));



CREATE POLICY "payments_vendor_read" ON "public"."payments" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."order_items" "oi"
     JOIN "public"."orders" "o" ON (("o"."id" = "oi"."order_id")))
  WHERE (("oi"."order_id" = "payments"."order_id") AND ("oi"."vendor_id" = "public"."get_my_vendor_id"())))));



ALTER TABLE "public"."platform_accounts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."product_images" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_images_admin_all" ON "public"."product_images" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "product_images_public_read" ON "public"."product_images" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."products" "p"
  WHERE (("p"."id" = "product_images"."product_id") AND ("p"."status" = 'active'::"text")))));



CREATE POLICY "product_images_vendor_all" ON "public"."product_images" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."products" "p"
  WHERE (("p"."id" = "product_images"."product_id") AND ("p"."vendor_id" = "public"."get_my_vendor_id"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."products" "p"
  WHERE (("p"."id" = "product_images"."product_id") AND ("p"."vendor_id" = "public"."get_my_vendor_id"())))));



ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "products_admin_all" ON "public"."products" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "products_public_read" ON "public"."products" FOR SELECT USING ((("status" = 'active'::"text") AND ("deleted_at" IS NULL)));



CREATE POLICY "products_vendor_delete" ON "public"."products" FOR DELETE TO "authenticated" USING (("vendor_id" = "public"."get_my_vendor_id"()));



CREATE POLICY "products_vendor_insert" ON "public"."products" FOR INSERT TO "authenticated" WITH CHECK (("vendor_id" = "public"."get_my_vendor_id"()));



CREATE POLICY "products_vendor_read" ON "public"."products" FOR SELECT TO "authenticated" USING (("vendor_id" = "public"."get_my_vendor_id"()));



CREATE POLICY "products_vendor_update" ON "public"."products" FOR UPDATE TO "authenticated" USING (("vendor_id" = "public"."get_my_vendor_id"())) WITH CHECK (("vendor_id" = "public"."get_my_vendor_id"()));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_insert_own" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("id" = "auth"."uid"()));



CREATE POLICY "profiles_select_own" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("id" = "auth"."uid"()) OR "public"."is_admin"()));



CREATE POLICY "profiles_update_own" ON "public"."profiles" FOR UPDATE TO "authenticated" USING ((("id" = "auth"."uid"()) OR "public"."is_admin"())) WITH CHECK ((("id" = "auth"."uid"()) OR "public"."is_admin"()));



ALTER TABLE "public"."publishing_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."scripts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "service_all_ai_providers" ON "public"."ai_providers" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_content_concepts" ON "public"."content_concepts" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_content_projects" ON "public"."content_projects" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_content_queue" ON "public"."content_queue" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_generation_jobs" ON "public"."generation_jobs" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_media_assets" ON "public"."media_assets" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_platform_accounts" ON "public"."platform_accounts" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_publishing_history" ON "public"."publishing_history" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_scripts" ON "public"."scripts" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_system_settings" ON "public"."system_settings" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "service_all_usage_records" ON "public"."usage_records" USING (("auth"."role"() = 'service_role'::"text"));



ALTER TABLE "public"."system_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."usage_records" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."vendors" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "vendors_admin_all" ON "public"."vendors" TO "authenticated" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());



CREATE POLICY "vendors_own_read" ON "public"."vendors" FOR SELECT TO "authenticated" USING ((("profile_id" = "auth"."uid"()) OR "public"."is_admin"()));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































REVOKE ALL ON FUNCTION "public"."assert_delivery_status_caller"("p_delivery_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."assert_delivery_status_caller"("p_delivery_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."assert_server_only_context"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."assert_server_only_context"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_idempotency_key"("p_key" "text", "p_requester_type" "text", "p_requester_id" "text", "p_request_hash" "text", "p_request_method" "text", "p_request_path" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_idempotency_key"("p_key" "text", "p_requester_type" "text", "p_requester_id" "text", "p_request_hash" "text", "p_request_method" "text", "p_request_path" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."claim_pending_whatsapp_notifications"("p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."claim_pending_whatsapp_notifications"("p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cleanup_expired_trash_products"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cleanup_expired_trash_products"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cleanup_idempotency_keys"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cleanup_idempotency_keys"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."confirm_deposit_payment"("p_payment_id" "uuid", "p_transaction_reference" "text", "p_payment_method" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_deposit_payment"("p_payment_id" "uuid", "p_transaction_reference" "text", "p_payment_method" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."confirm_full_payment"("p_payment_id" "uuid", "p_transaction_reference" "text", "p_payment_method" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_full_payment"("p_payment_id" "uuid", "p_transaction_reference" "text", "p_payment_method" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_delivery_when_ready"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_delivery_when_ready"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_order"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_order"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_order_with_country"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text", "p_country" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_order_with_country"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text", "p_country" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_order_with_integer_xof_amounts"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_order_with_integer_xof_amounts"("p_customer_id" "uuid", "p_customer_name" "text", "p_customer_phone" "text", "p_customer_whatsapp" "text", "p_delivery_address" "text", "p_delivery_city" "text", "p_delivery_zone_id" "uuid", "p_delivery_required" boolean, "p_customer_notes" "text", "p_items" "jsonb", "p_customer_email" "text", "p_provider" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."enforce_profiles_role_guard"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enforce_profiles_role_guard"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_admin_order_summary"("p_order_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_admin_order_summary"("p_order_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_my_role"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_my_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_role"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_vendor_id"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_vendor_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_vendor_id"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_order_by_email"("p_order_number" "text", "p_email" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_order_by_email"("p_order_number" "text", "p_email" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_order_receipt"("p_order_number" "text", "p_tracking_token" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_order_receipt"("p_order_number" "text", "p_tracking_token" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_order_receipt"("p_order_number" "text", "p_tracking_token" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_order_receipt"("p_order_number" "text", "p_tracking_token" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_order_tracking"("p_order_number" "text", "p_tracking_token" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_order_tracking"("p_order_number" "text", "p_tracking_token" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_order_tracking"("p_order_number" "text", "p_tracking_token" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_order_tracking"("p_order_number" "text", "p_tracking_token" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_customer_of_order"("check_order_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_customer_of_order"("check_order_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_customer_of_order"("check_order_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_driver"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_driver"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_driver"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_product_visible"("p_status" "text", "p_deleted_at" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."is_product_visible"("p_status" "text", "p_deleted_at" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_product_visible"("p_status" "text", "p_deleted_at" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."is_vendor"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_vendor"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_vendor"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_vendor_of_order"("check_order_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_vendor_of_order"("check_order_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_vendor_of_order"("check_order_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."order_has_vendor_items"("p_order_id" "uuid", "p_vendor_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."order_has_vendor_items"("p_order_id" "uuid", "p_vendor_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."order_has_vendor_items"("p_order_id" "uuid", "p_vendor_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."prepare_admin_order_notification"("p_order_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prepare_admin_order_notification"("p_order_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."prepare_order_notifications"("p_order_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prepare_order_notifications"("p_order_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."prepare_vendor_order_notification"("p_order_id" "uuid", "p_vendor_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prepare_vendor_order_notification"("p_order_id" "uuid", "p_vendor_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."product_sales_counts"("p_product_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."product_sales_counts"("p_product_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."product_sales_counts"("p_product_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."product_sales_counts"("p_product_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."release_expired_order_reservations"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."release_expired_order_reservations"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."restore_order_stock"("p_order_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."restore_order_stock"("p_order_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."store_idempotency_response"("p_key" "text", "p_response_status" integer, "p_response_body" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."store_idempotency_response"("p_key" "text", "p_response_status" integer, "p_response_body" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."trigger_order_notifications"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."trigger_order_notifications"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_delivery_status"("p_delivery_id" "uuid", "p_new_status" "public"."delivery_status", "p_note" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_delivery_status"("p_delivery_id" "uuid", "p_new_status" "public"."delivery_status", "p_note" "text") TO "service_role";


















GRANT ALL ON TABLE "public"."ai_providers" TO "anon";
GRANT ALL ON TABLE "public"."ai_providers" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_providers" TO "service_role";



GRANT ALL ON TABLE "public"."categories" TO "anon";
GRANT ALL ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";



GRANT ALL ON TABLE "public"."content_concepts" TO "anon";
GRANT ALL ON TABLE "public"."content_concepts" TO "authenticated";
GRANT ALL ON TABLE "public"."content_concepts" TO "service_role";



GRANT ALL ON TABLE "public"."content_projects" TO "anon";
GRANT ALL ON TABLE "public"."content_projects" TO "authenticated";
GRANT ALL ON TABLE "public"."content_projects" TO "service_role";



GRANT ALL ON TABLE "public"."content_queue" TO "anon";
GRANT ALL ON TABLE "public"."content_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."content_queue" TO "service_role";



GRANT ALL ON TABLE "public"."deliveries" TO "anon";
GRANT ALL ON TABLE "public"."deliveries" TO "authenticated";
GRANT ALL ON TABLE "public"."deliveries" TO "service_role";



GRANT ALL ON TABLE "public"."delivery_zones" TO "anon";
GRANT ALL ON TABLE "public"."delivery_zones" TO "authenticated";
GRANT ALL ON TABLE "public"."delivery_zones" TO "service_role";



GRANT ALL ON TABLE "public"."drivers" TO "anon";
GRANT ALL ON TABLE "public"."drivers" TO "authenticated";
GRANT ALL ON TABLE "public"."drivers" TO "service_role";



GRANT ALL ON TABLE "public"."generation_jobs" TO "anon";
GRANT ALL ON TABLE "public"."generation_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."generation_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."idempotency_keys" TO "anon";
GRANT ALL ON TABLE "public"."idempotency_keys" TO "authenticated";
GRANT ALL ON TABLE "public"."idempotency_keys" TO "service_role";



GRANT ALL ON TABLE "public"."media_assets" TO "anon";
GRANT ALL ON TABLE "public"."media_assets" TO "authenticated";
GRANT ALL ON TABLE "public"."media_assets" TO "service_role";



GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT ALL ON TABLE "public"."order_items" TO "service_role";



GRANT ALL ON TABLE "public"."order_status_history" TO "anon";
GRANT ALL ON TABLE "public"."order_status_history" TO "authenticated";
GRANT ALL ON TABLE "public"."order_status_history" TO "service_role";



GRANT ALL ON TABLE "public"."orders" TO "service_role";



GRANT ALL ON TABLE "public"."payments" TO "service_role";



GRANT ALL ON TABLE "public"."platform_accounts" TO "anon";
GRANT ALL ON TABLE "public"."platform_accounts" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_accounts" TO "service_role";



GRANT ALL ON TABLE "public"."product_images" TO "anon";
GRANT ALL ON TABLE "public"."product_images" TO "authenticated";
GRANT ALL ON TABLE "public"."product_images" TO "service_role";



GRANT ALL ON TABLE "public"."products" TO "anon";
GRANT ALL ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."publishing_history" TO "anon";
GRANT ALL ON TABLE "public"."publishing_history" TO "authenticated";
GRANT ALL ON TABLE "public"."publishing_history" TO "service_role";



GRANT ALL ON TABLE "public"."scripts" TO "anon";
GRANT ALL ON TABLE "public"."scripts" TO "authenticated";
GRANT ALL ON TABLE "public"."scripts" TO "service_role";



GRANT ALL ON TABLE "public"."system_settings" TO "anon";
GRANT ALL ON TABLE "public"."system_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."system_settings" TO "service_role";



GRANT ALL ON TABLE "public"."usage_records" TO "anon";
GRANT ALL ON TABLE "public"."usage_records" TO "authenticated";
GRANT ALL ON TABLE "public"."usage_records" TO "service_role";



GRANT ALL ON TABLE "public"."vendors" TO "anon";
GRANT ALL ON TABLE "public"."vendors" TO "authenticated";
GRANT ALL ON TABLE "public"."vendors" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































