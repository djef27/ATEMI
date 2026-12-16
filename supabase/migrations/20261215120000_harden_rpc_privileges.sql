-- Non appliqué. À exécuter d'abord sur le sandbox ; jamais sur la production sans autorisation écrite.
--
-- Objet : durcissement minimal des privilèges EXECUTE sur 4 fonctions RPC sensibles
-- (confirm_full_payment, confirm_deposit_payment, restore_order_stock,
--  release_expired_order_reservations). Lecture/décision fondée sur l'audit local
-- (docs/audit/REVOKE_ORDER_ANALYSIS.md) ; AUCUN SQL exécuté par cet agent.
--
-- Ce fichier ne touche PAS :
--   - claim_pending_whatsapp_notifications (bug connu : RETURNING jsonb_agg dans
--     un UPDATE -> PostgreSQL 42803 ; fonction inutilisable en l'état, à corriger
--     séparément) ;
--   - toute autre fonction.
--
-- Ordre d'application recommandé : sandbox d'abord, vérification (voir
-- docs/production/RPC_HARDENING_RUNBOOK.md), puis production UNIQUEMENT après
-- autorisation écrite du propriétaire.
--
-- ---------------------------------------------------------------------------
-- ANNULATION EXACTE (DANGEREUSE — ré-expose les fonctions aux rôles clients).
-- À n'utiliser qu'en connaissance de cause sur un environnement non exposé.
-- ---------------------------------------------------------------------------
-- REVOKE EXECUTE ON FUNCTION public.confirm_full_payment(uuid, text, text)
--   FROM service_role;
-- GRANT EXECUTE ON FUNCTION public.confirm_full_payment(uuid, text, text)
--   TO PUBLIC, anon, authenticated;
--
-- REVOKE EXECUTE ON FUNCTION public.confirm_deposit_payment(uuid, text, text)
--   FROM service_role;
-- GRANT EXECUTE ON FUNCTION public.confirm_deposit_payment(uuid, text, text)
--   TO PUBLIC, anon, authenticated;
--
-- REVOKE EXECUTE ON FUNCTION public.restore_order_stock(uuid)
--   FROM service_role;
-- GRANT EXECUTE ON FUNCTION public.restore_order_stock(uuid)
--   TO PUBLIC, anon, authenticated;
--
-- REVOKE EXECUTE ON FUNCTION public.release_expired_order_reservations()
--   FROM service_role;
-- GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations()
--   TO PUBLIC, anon, authenticated;
-- ---------------------------------------------------------------------------

-- confirm_full_payment(uuid, text, text)
REVOKE EXECUTE ON FUNCTION public.confirm_full_payment(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_full_payment(uuid, text, text)
  TO service_role;

-- confirm_deposit_payment(uuid, text, text)
REVOKE EXECUTE ON FUNCTION public.confirm_deposit_payment(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_deposit_payment(uuid, text, text)
  TO service_role;

-- restore_order_stock(uuid)
REVOKE EXECUTE ON FUNCTION public.restore_order_stock(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_order_stock(uuid)
  TO service_role;

-- release_expired_order_reservations()
REVOKE EXECUTE ON FUNCTION public.release_expired_order_reservations()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations()
  TO service_role;
