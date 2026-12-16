-- À exécuter d'abord sur le sandbox ; jamais sur la production sans autorisation écrite.
--
-- Objet : garantir un corps EXÉCUTABLE pour
--         public.claim_pending_whatsapp_notifications(integer)
--         (définition d'origine : supabase/migrations/20260911130000_notification_dispatcher.sql:50)
--
-- Bug d'origine (42803) : le corps d'origine faisait
--     update ... returning jsonb_agg(jsonb_build_object(...)) into v_rows
-- ce qui est illégal : une agrégation n'est pas autorisée dans RETURNING
-- (SQLSTATE 42803 : aggregate functions are not allowed in RETURNING).
-- La fonction était inutilisable.
--
-- Bug du correctif (0A000) — attrapé par le dry-run sandbox (étape 3 du
-- GO_LIVE_RUNBOOK, 2026-12-16) : la première version de cette migration
-- emballait le CTE dans une expression
--     v_rows := coalesce((with claimed as (update ...) select ...), '[]')
-- ce qui échoue à l'exécution avec
--     SQLSTATE 0A000 : WITH clause containing a data-modifying statement
--     must be at the top level
-- Le CREATE OR REPLACE ne valide que la syntaxe : l'erreur n'apparaît qu'à
-- l'appel (constaté par select claim_pending_whatsapp_notifications(1)
-- -> 0A000, CONTEXT: line 12 at assignment). db lint le signalait aussi.
--
-- Correction : le CTE "claimed" fait l'UPDATE atomique (FOR UPDATE SKIP LOCKED,
-- même sémantique que l'original) au NIVEAU SUPÉRIEUR de l'instruction
-- SELECT ... INTO v_rows ; l'agrégat est calculé sur le CTE, puis le
-- coalesce est appliqué au retour. Corps aligné sur celui observé en
-- production (lecture de pg_proc.prosrc le 2026-12-16 : pattern INTO,
-- aucune expression CTE imbriquée), où la fonction est déjà corrigée
-- manuellement — cette migration rend le dépôt local capable de reproduire
-- cet état sur une base neuve.
--
-- Résultat inchangé : jsonb array de {id, recipient_phone, message, attempts},
-- [] quand rien n'est à réclamer.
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
  if v_limit < 1 then v_limit := 10; end if;

  with claimed as (
    update public.notifications n
    set status = 'sending', updated_at = now()
    where n.id in (
      select sub.id
      from public.notifications sub
      where sub.channel = 'whatsapp'
        and (
          (sub.status = 'pending' and (sub.next_retry_at is null or sub.next_retry_at <= now()))
          or
          (sub.status = 'sending' and sub.updated_at < now() - interval '2 minutes')
        )
      order by sub.created_at asc
      limit v_limit
      for update skip locked
    )
    returning n.id, n.recipient_phone, n.message, n.attempts
  )
  select jsonb_agg(jsonb_build_object(
           'id', id, 'recipient_phone', recipient_phone,
           'message', message, 'attempts', attempts))
  into v_rows
  from claimed;

  return coalesce(v_rows, '[]'::jsonb);
end;
$fn$;

-- Privilèges inchangés (le CREATE OR REPLACE préserve les ACL, mais on
-- réaffirme volontairement : service_role seul, jamais PUBLIC/anon/authenticated).
REVOKE ALL ON FUNCTION public.claim_pending_whatsapp_notifications(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_pending_whatsapp_notifications(integer) TO service_role;
