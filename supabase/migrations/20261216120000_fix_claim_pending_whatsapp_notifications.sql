-- Non appliqué. À exécuter d'abord sur le sandbox ; jamais sur la production sans autorisation écrite.
--
-- Objet : correction du bug PostgreSQL 42803 sur
--         public.claim_pending_whatsapp_notifications(integer)
--         (définition : supabase/migrations/20260911130000_notification_dispatcher.sql:50)
--
-- Bug : le corps utilisait
--     update ... returning jsonb_agg(jsonb_build_object(...))
-- ce qui est illégal en PostgreSQL (SQLSTATE 42803 : aggregate functions are
-- not allowed in RETURNING). La fonction était donc inutilisable.
--
-- Correction : le CTE "claimed" fait l'UPDATE atomique (FOR UPDATE SKIP
-- LOCKED, même sémantique que l'original) et renvoie les lignes mises à
-- jour ; l'agrégat jsonb_agg est calculé APRÈS coupure, sur le CTE.
-- Le résultat (jsonb array de {id, recipient_phone, message, attempts})
-- est inchangé.
--
-- Hors périmètre volontaire : aucune autre fonction n'est modifiée.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.claim_pending_whatsapp_notifications(
  p_limit integer DEFAULT 10
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
declare
    v_limit integer;
    v_rows jsonb;
begin

    v_limit := coalesce(p_limit, 10);
    if v_limit < 1 then
        v_limit := 10;
    end if;

    v_rows := coalesce((
        with claimed as (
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
            returning n.id, n.recipient_phone, n.message, n.attempts
        )
        select jsonb_agg(
            jsonb_build_object(
                'id', c.id,
                'recipient_phone', c.recipient_phone,
                'message', c.message,
                'attempts', c.attempts
            )
        )
        from claimed c
    ), '[]'::jsonb);

    return v_rows;

end;
$fn$;

-- Privilèges inchangés (le CREATE OR REPLACE préserve les ACL, mais on
-- réaffirme volontairement : service_role seul, jamais PUBLIC/anon/authenticated).
REVOKE ALL ON FUNCTION public.claim_pending_whatsapp_notifications(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_pending_whatsapp_notifications(integer) TO service_role;
