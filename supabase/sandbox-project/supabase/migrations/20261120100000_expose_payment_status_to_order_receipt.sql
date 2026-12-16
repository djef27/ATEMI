-- Expose the deposit payment status to the customer return page so a declined
-- or canceled payment can offer a retry without changing the order status.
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
BEGIN
    SELECT
        o.id,
        o.order_number,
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
        o.delivery_balance,
        o.status,
        o.created_at
    INTO v_order
    FROM public.orders o
    WHERE o.order_number = trim(p_order_number)
      AND o.tracking_token = p_tracking_token;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Commande introuvable ou reçu invalide';
    END IF;

    SELECT p.status::text
    INTO v_payment_status
    FROM public.payments p
    WHERE p.order_id = v_order.id
      AND p.payment_type = 'deposit'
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
            'payment_status', v_payment_status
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
