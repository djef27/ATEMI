-- MIGRATION NON APPLIQUÉE — application nécessitant autorisation explicite du propriétaire.
-- BIZ-005 — create_order : compter les vendeurs DISTINCTS, pas les lignes produit.
--
-- Bug d'origine (20260930000000, lignes 375-387) : `v_vendor_count` était
-- incrémenté à chaque LIGNE produit. Un panier de deux articles d'un même
-- vendeur portait le compteur à 2, positionnait `orders.vendor_id` à NULL et
-- faisait disparaître la commande du dashboard vendeur (ni commande, ni CA).
--
-- Correctif : le compteur n'augmente que lorsqu'un `vendor_id` jamais
-- rencontré apparaît. Deux articles d'un même vendeur restent mono-vendeur ;
-- seul un vrai panier multi-vendeurs met `orders.vendor_id` à NULL
-- (lecture vendeur via order_items, inchangée).
--
-- Le corps est repris intégralement de la dernière définition de
-- public.create_order (20260930000000) avec le seul correctif de comptage :
-- CREATE OR REPLACE conserve signature, SECURITY DEFINER et privilèges.
-- Aucune migration n'a été appliquée, aucune opération financière ni requête
-- distante n'a été effectuée. La vérification runtime reste NON VÉRIFIÉE sans
-- base de test autorisée.

CREATE OR REPLACE FUNCTION public.create_order(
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
SET search_path TO 'public'
AS $function$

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

$function$;

REVOKE ALL ON FUNCTION public.create_order(
  uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order(
  uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text
) TO service_role;

DO $$
BEGIN
  IF has_function_privilege(
    'anon',
    'public.create_order(uuid,text,text,text,text,text,uuid,boolean,text,jsonb,text,text)',
    'EXECUTE'
  ) OR has_function_privilege(
    'authenticated',
    'public.create_order(uuid,text,text,text,text,text,uuid,boolean,text,jsonb,text,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'create_order must not be executable by anon or authenticated';
  END IF;

  IF NOT has_function_privilege(
    'service_role',
    'public.create_order(uuid,text,text,text,text,text,uuid,boolean,text,jsonb,text,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'service_role must be able to execute create_order';
  END IF;
END
$$;
