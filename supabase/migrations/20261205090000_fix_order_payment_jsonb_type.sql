-- PostgreSQL cannot resolve to_jsonb(anyelement) for an untyped string
-- literal. Preserve the deployed RPC body and privileges, fixing only its
-- full-payment model JSON value.
DO $migration$
DECLARE
  v_function regprocedure := to_regprocedure(
    'public.create_order_with_integer_xof_amounts(uuid,text,text,text,text,text,uuid,boolean,text,jsonb,text,text)'
  );
  v_definition text;
  v_untyped_expression constant text := 'to_jsonb(''full_payment'')';
  v_typed_expression constant text := 'to_jsonb(''full_payment''::text)';
BEGIN
  IF v_function IS NULL THEN
    RAISE EXCEPTION 'create_order_with_integer_xof_amounts(uuid, ...) is missing';
  END IF;

  SELECT pg_get_functiondef(v_function)
  INTO v_definition;

  IF position(v_typed_expression IN v_definition) > 0
     AND position(v_untyped_expression IN v_definition) = 0 THEN
    RETURN;
  END IF;

  IF length(v_definition) - length(replace(v_definition, v_untyped_expression, ''))
     <> length(v_untyped_expression) THEN
    RAISE EXCEPTION 'Unexpected create_order_with_integer_xof_amounts body; refusing to patch';
  END IF;

  EXECUTE replace(v_definition, v_untyped_expression, v_typed_expression);
END
$migration$;
