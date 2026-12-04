-- MIGRATION NON APPLIQUÉE — application nécessitant autorisation explicite du propriétaire
-- ============================================================================
-- 20261130120000_phase2_rls_role_hardening.sql
--
-- PRÉPARATION LOCALE UNIQUEMENT. Aucune exécution en base, aucune connexion à
-- un projet distant, aucune donnée existante modifiée, aucune table supprimée.
-- Ce fichier est un livrable de la Phase 2 (DB-001..DB-007, AUTH-001) du plan
-- docs/audit/PLAN.md. Son exécution nécessite une autorisation explicite du
-- propriétaire et une vérification préalable de l'état réel du schéma distant.
--
-- PRINCIPES
--   - Idempotent : CREATE OR REPLACE, DROP TRIGGER IF EXISTS, REVOKE/GRANT
--     répétables, gardes injectées une seule fois (marqueur dans le corps).
--   - Non destructeur : aucun DROP TABLE, TRUNCATE, DELETE ni UPDATE de données.
--   - Fail-loud : les assertions sur le catalogue lèvent une exception si un
--     privilège client subsiste ou si un corps de fonction n'est pas reconnu.
--   - Les fonctions ajoutées sont SECURITY DEFINER avec search_path figé à ''
--     (tous les objets sont qualifiés : public., auth.).
--
-- RAPPEL IMPORTANT : la constante « NON VÉRIFIÉ » s'applique à l'état réel de la
-- base distante. Les privilèges et les corps de fonctions décrits ici proviennent
-- de remote_schema_backup.sql, de supabase/migration_backup/ et des migrations
-- locales ; ils n'ont pas été confrontés à la production.
-- ============================================================================


-- ============================================================================
-- A. AUTH-001 — profiles : impossible pour un client de s'auto-attribuer
--    role ou is_active.
--    Le trigger force 'customer' / true à l'INSERT côté client et refuse tout
--    UPDATE de ces deux colonnes. Le contexte service_role (ou un appel SQL
--   Administratif sans JWT utilisateur) reste libre de gérer les rôles.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_profiles_role_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $fn$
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
$fn$;

-- Le trigger s'exécute avec les droits de la fonction, pas ceux de l'appelant :
-- retirer EXECUTE aux rôles clients évite aussi un appel RPC direct de la garde.
REVOKE ALL ON FUNCTION public.enforce_profiles_role_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_profiles_role_guard() TO service_role;

DROP TRIGGER IF EXISTS trg_profiles_role_guard ON public.profiles;
CREATE TRIGGER trg_profiles_role_guard
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profiles_role_guard();

-- Défense en profondeur : retrait des droits de UPDATE sur les deux colonnes
-- sensibles pour les rôles clients (la RLS continue d'autoriser les autres
-- colonnes du propre profil).
DO $phase2$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM pg_attribute
       WHERE attrelid = 'public.profiles'::regclass
         AND attname IN ('role', 'is_active')
         AND NOT attisdropped
     ) THEN
    EXECUTE 'REVOKE UPDATE (role, is_active) ON public.profiles FROM PUBLIC, anon, authenticated';
  END IF;
END
$phase2$;


-- ============================================================================
-- B. Garde applicative partagée — DB-001
--    Contrôle auth.uid() destiné à confirm_deposit_payment.
--    La fonction reste appelable uniquement en contexte serveur (service_role).
--    Si une variante devait rester appelable par un utilisateur authentifié,
--    ce contrôle doit être adapté (autorisation explicite requise) : ici tout
--    appel portant un uid utilisateur est refusé, par conception.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.assert_server_only_context()
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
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
$fn$;

REVOKE ALL ON FUNCTION public.assert_server_only_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_server_only_context() TO service_role;

-- Signature connue du backup distant : statement explicite, protégé par
-- to_regprocedure pour ne jamais échouer sur une signature absente ou changée.
DO $phase2$
BEGIN
  IF to_regprocedure('public.confirm_deposit_payment(uuid, text, text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.confirm_deposit_payment(uuid, text, text)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.confirm_deposit_payment(uuid, text, text)
      TO service_role;
  END IF;
END
$phase2$;


-- ============================================================================
-- C. DB-002 — garde d'appel de update_delivery_status.
--    Autorise : service_role, is_admin(), ou is_driver() uniquement si le
--    driver actif est bien celui auquel la livraison est assignée.
--    Le contrôle est injecté dans le corps de la RPC existante sans réécrire
--    sa logique métier (transitions et synchronisation de commande).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.assert_delivery_status_caller(p_delivery_id uuid)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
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
$fn$;

REVOKE ALL ON FUNCTION public.assert_delivery_status_caller(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_delivery_status_caller(uuid) TO service_role;

DO $phase2$
BEGIN
  IF to_regprocedure('public.update_delivery_status(uuid, public.delivery_status, text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.update_delivery_status(uuid, public.delivery_status, text)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.update_delivery_status(uuid, public.delivery_status, text)
      TO service_role;
  END IF;
END
$phase2$;


-- ============================================================================
-- D. Verrouillage catalogue de toutes les signatures sensibles.
--    Les fonctions sont identifiées par nom dans pg_proc ; les signatures sont
--    construites depuis pg_get_function_identity_arguments (REVOKE/GRANT) et
--    depuis proargtypes/format_type (assertions). Aucune signature n'est devinée.
-- ============================================================================

DO $phase2$
DECLARE
  v_fn        record;
  v_sig_ident text;
  v_sig_types text;
BEGIN
  FOR v_fn IN
    SELECT p.oid,
           n.nspname,
           p.proname,
           pg_get_function_identity_arguments(p.oid) AS identity_args,
           (
             SELECT string_agg(format_type(t, NULL), ', ' ORDER BY ord)
             FROM unnest(p.proargtypes) WITH ORDINALITY AS a(t, ord)
           ) AS args_types
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = ANY (ARRAY[
        'confirm_deposit_payment',             -- DB-001
        'update_delivery_status',              -- DB-002
        'get_order_by_email',                  -- DB-006
        'prepare_order_notifications',         -- DB-005
        'prepare_vendor_order_notification',   -- DB-005
        'prepare_admin_order_notification',    -- DB-005
        'create_delivery_when_ready',          -- DB-005
        'trigger_order_notifications'          -- DB-005
      ])
  LOOP
    v_sig_ident := format('%I.%I(%s)', v_fn.nspname, v_fn.proname, v_fn.identity_args);
    v_sig_types := format('%I.%I(%s)', v_fn.nspname, v_fn.proname, v_fn.args_types);

    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig_ident);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_sig_ident);

    -- PUBLIC n'étant pas un rôle, son éventuel EXECUTE est lu dans proacl
    -- après les REVOKE (la variable v_fn.proacl était l'ACL avant modification).
    IF EXISTS (
         SELECT 1
         FROM pg_proc p2
         WHERE p2.oid = v_fn.oid
           AND (
             p2.proacl IS NULL
             OR EXISTS (
               SELECT 1 FROM aclexplode(p2.proacl) a
               WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
             )
           )
       )
       OR has_function_privilege('anon', v_sig_types, 'EXECUTE')
       OR has_function_privilege('authenticated', v_sig_types, 'EXECUTE')
    THEN
      RAISE EXCEPTION 'Privilège client résiduel sur %', v_sig_types;
    END IF;

    IF NOT has_function_privilege('service_role', v_sig_types, 'EXECUTE') THEN
      RAISE EXCEPTION 'service_role doit pouvoir exécuter %', v_sig_types;
    END IF;

    RAISE NOTICE 'RPC verrouillée sur service_role : %', v_sig_types;
  END LOOP;
END
$phase2$;


-- ============================================================================
-- E. DB-003 — ancienne create_order à 10 arguments.
--    La signature 10 args du backup est contournable depuis le navigateur ;
--    la signature 12 args est déjà verrouillée par 20261009190000 et n'est
--    volontairement pas touchée ici. On filtre sur pronargs = 10 plutôt que
--    d'écrire une signature supposée.
-- ============================================================================

DO $phase2$
DECLARE
  v_fn     record;
  v_sig    text;
  v_count  integer := 0;
BEGIN
  FOR v_fn IN
    SELECT p.oid,
           n.nspname,
           p.proname,
           pg_get_function_identity_arguments(p.oid) AS identity_args,
           format('%I.%I(%s)', n.nspname, p.proname,
             (
               SELECT string_agg(format_type(t, NULL), ', ' ORDER BY ord)
               FROM unnest(p.proargtypes) WITH ORDINALITY AS a(t, ord)
             )) AS sig_types
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'create_order'
      AND p.pronargs = 10
  LOOP
    v_sig := format('%I.%I(%s)', v_fn.nspname, v_fn.proname, v_fn.identity_args);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_sig);

    IF has_function_privilege('anon', v_fn.sig_types, 'EXECUTE')
       OR has_function_privilege('authenticated', v_fn.sig_types, 'EXECUTE') THEN
      RAISE EXCEPTION 'Ancienne create_order encore exposée : %', v_fn.sig_types;
    END IF;
    v_count := v_count + 1;
  END LOOP;

  RAISE NOTICE 'Anciennes create_order (10 arguments) verrouillées : %', v_count;
END
$phase2$;


-- ============================================================================
-- F. DB-004 — helpers RLS alignés sur le schéma de production.
--      get_my_vendor_id() : v.status = 'active'
--      is_driver()        : driver actif lié au profil authentifié et profil actif
--    Le type public.app_role de production ne contient pas la valeur 'driver' ;
--    l'affectation chauffeur est portée par public.drivers.profile_id.
--    Les droits existants sont conservés par CREATE OR REPLACE.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_my_vendor_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT v.id
  FROM public.vendors v
  WHERE v.profile_id = auth.uid()
    AND v.status = 'active'
  LIMIT 1;
$fn$;

CREATE OR REPLACE FUNCTION public.is_driver()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT EXISTS (
    SELECT 1
    FROM public.drivers d
    JOIN public.profiles p ON p.id = d.profile_id
    WHERE d.profile_id = auth.uid()
      AND d.status = 'active'
      AND p.is_active = true
  );
$fn$;

DO $phase2$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('get_my_vendor_id', 'is_driver')
      AND NOT EXISTS (
        SELECT 1
        FROM unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        WHERE cfg LIKE 'search_path=%'
      )
  ) THEN
    RAISE EXCEPTION 'Helper RLS sans search_path figé : get_my_vendor_id/is_driver';
  END IF;
END
$phase2$;


-- ============================================================================
-- G. DB-006 — get_order_by_email(text, text) : la route serveur
--    /api/order/recovery utilise déjà le client service_role ; le RPC ne doit
--    plus être exposé aux navigateurs (y compris authentifiés).
-- ============================================================================

DO $phase2$
BEGIN
  IF to_regprocedure('public.get_order_by_email(text, text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_order_by_email(TEXT, TEXT)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.get_order_by_email(TEXT, TEXT)
      TO service_role;

    IF EXISTS (
         SELECT 1
         FROM pg_proc p
         WHERE p.oid = 'public.get_order_by_email(text,text)'::regprocedure
           AND EXISTS (
             SELECT 1 FROM aclexplode(p.proacl) a
             WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
           )
       )
       OR has_function_privilege('anon', 'public.get_order_by_email(text,text)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.get_order_by_email(text,text)', 'EXECUTE') THEN
      RAISE EXCEPTION 'get_order_by_email encore exposé aux rôles clients';
    END IF;
    IF NOT has_function_privilege('service_role', 'public.get_order_by_email(text,text)', 'EXECUTE') THEN
      RAISE EXCEPTION 'service_role doit pouvoir exécuter get_order_by_email';
    END IF;
  END IF;
END
$phase2$;


-- ============================================================================
-- H. Injection des gardes dans les corps existants (DB-001, DB-002).
--    On récupère la définition exacte via pg_get_functiondef et on insère
--    uniquement un PERFORM juste après le BEGIN du corps. Le marqueur rend
--    l'opération idempotente ; si le corps n'est pas reconnu, on échoue
--    bruyamment plutôt que de remplacer une logique financière inconnue.
--    $1 est utilisé pour l'identifiant de livraison afin de ne pas dépendre
--    du nom du paramètre distant.
-- ============================================================================

DO $phase2$
DECLARE
  v_fn      record;
  v_def     text;
  v_new_def text;
BEGIN
  FOR v_fn IN
    SELECT p.oid,
           format('%I.%I(%s)', n.nspname, p.proname,
             pg_get_function_identity_arguments(p.oid)) AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'confirm_deposit_payment'
  LOOP
    v_def := pg_get_functiondef(v_fn.oid);
    IF position('public.assert_server_only_context()' IN v_def) > 0 THEN
      CONTINUE;
    END IF;

    v_new_def := regexp_replace(
      v_def,
      '(?is)(\$[A-Za-z0-9_]*\$.*?\mbegin\M)',
      E'\\&' || E'\n' || '    PERFORM public.assert_server_only_context();'
    );

    IF position('public.assert_server_only_context()' IN v_new_def) = 0 THEN
      RAISE EXCEPTION 'Garde auth.uid() non injectable dans % : corps non reconnu', v_fn.sig;
    END IF;
    EXECUTE v_new_def;
    RAISE NOTICE 'Garde serveur injectée dans %', v_fn.sig;
  END LOOP;
END
$phase2$;

DO $phase2$
DECLARE
  v_fn      record;
  v_def     text;
  v_new_def text;
BEGIN
  FOR v_fn IN
    SELECT p.oid,
           format('%I.%I(%s)', n.nspname, p.proname,
             pg_get_function_identity_arguments(p.oid)) AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'update_delivery_status'
  LOOP
    v_def := pg_get_functiondef(v_fn.oid);
    IF position('public.assert_delivery_status_caller($1)' IN v_def) > 0 THEN
      CONTINUE;
    END IF;

    v_new_def := regexp_replace(
      v_def,
      '(?is)(\$[A-Za-z0-9_]*\$.*?\mbegin\M)',
      E'\\&' || E'\n' || '    PERFORM public.assert_delivery_status_caller($1);'
    );

    IF position('public.assert_delivery_status_caller($1)' IN v_new_def) = 0 THEN
      RAISE EXCEPTION 'Garde driver/admin non injectable dans % : corps non reconnu', v_fn.sig;
    END IF;
    EXECUTE v_new_def;
    RAISE NOTICE 'Garde is_admin()/is_driver() injectée dans %', v_fn.sig;
  END LOOP;
END
$phase2$;


-- ============================================================================
-- I. DB-007 — aucune règle RLS d'INSERT anon sur public.vendors n'est ajoutée.
--    L'inscription vendeur doit passer par une route serveur avec validation
--    et rate limit (action Phase 3, hors de ce fichier). Dès que cette route
--    existe, les droits INSERT pourront être réservés au service_role.
--    État réel distant : NON VÉRIFIÉ (lecture seule à faire avant application).
-- ============================================================================

DO $phase2$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'vendors'
      AND pol.polcmd = 'a'                    -- INSERT (code catalogue PG)
      AND 0::oid = ANY (pol.polroles)         -- PUBLIC/anon
  ) THEN
    RAISE NOTICE 'DB-007 : une règle INSERT publique sur vendors existe ; à traiter en Phase 3';
  END IF;
END
$phase2$;


-- ============================================================================
-- RETOUR ARRIÈRE (informatif, NON EXÉCUTÉ ici ; nécessite autorisation)
-- Les REVOKE ci-dessus sont réversibles par des GRANT EXECUTE ciblés, mais
-- toute restoration d'accès client doit être décidée explicitement.
-- ============================================================================
