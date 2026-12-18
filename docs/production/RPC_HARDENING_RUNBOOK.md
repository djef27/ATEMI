# Runbook — durcissement des privilèges RPC (sandbox d'abord)

**Statut :** NON APPLIQUÉ. Document rédigé en lecture seule (aucun SQL exécuté, aucune connexion à une base, aucun secret affiché).

**Migration concernée (non appliquée) :** `supabase/migrations/20261215120000_harden_rpc_privileges.sql`

**Périmètre strict (les 4 fonctions ciblées) :**
- `public.confirm_full_payment(uuid, text, text)`
- `public.confirm_deposit_payment(uuid, text, text)`
- `public.restore_order_stock(uuid)`
- `public.release_expired_order_reservations()`

**Hors périmètre volontaire :** `claim_pending_whatsapp_notifications` (voir « Points ouverts »).

## 1. Pré-requis (avant toute exécution)

- Autorisation écrite du propriétaire pour le **sandbox**. **Aucune exécution sur la production sans autorisation écrite distincte.**
- Sauvegarde/point de restauration du sandbox disponible (ou snapshot de projet) avant application.
- Fenêtre de test : la confirmation de paiement et la libération de réservation de stock utilisent ces RPC côté serveur (service_role). Aucun client navigateur ne doit les appeler directement (c'est justement ce que le durcissement garantit).
- Ne jamais coller ni afficher de clé (`service_role`, anon, DB password) dans les tickets/logs.

## 2. Ordre d'application

1. **Sandbox uniquement** — appliquer `supabase/migrations/20261215120000_harden_rpc_privileges.sql` sur le projet sandbox.
2. **Vérifier les privilèges** (requête §3) sur le sandbox : `anon`/`authenticated` = `false`, `service_role` = `true` pour les 4 fonctions.
3. **Refaire le test d'achat** sur le sandbox (§4).
4. **Observer** : confirmer qu'un appel `anon` aux 4 fonctions est refusé (`permission denied` / SQLSTATE `42501`) et que le flux serveur (service_role) fonctionne.
5. **Production** — seulement après autorisation écrite, sauvegarde confirmée, et résultat sandbox consigné : appliquer la même migration, rejouer la vérification §3, puis un smoke test de paiement réel contrôlé.

Ne jamais appliquer directement en production avant validation sandbox.

## 3. Requête de vérification (lecture seule, à exécuter par un opérateur autorisé)

```sql
-- Vérification privilèges (lecture seule). À exécuter sur le sandbox après application.
select
  n.nspname as schema,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as args,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (
    (p.proname = 'confirm_full_payment' and pg_get_function_identity_arguments(p.oid) = 'p_payment_id uuid, p_transaction_reference text, p_payment_method text')
    or (p.proname = 'confirm_deposit_payment' and pg_get_function_identity_arguments(p.oid) = 'p_payment_id uuid, p_transaction_reference text, p_payment_method text')
    or (p.proname = 'restore_order_stock' and pg_get_function_identity_arguments(p.oid) = 'p_order_id uuid')
    or (p.proname = 'release_expired_order_reservations' and pg_get_function_identity_arguments(p.oid) = '')
  )
order by p.proname, args;
```

**Résultat attendu (les 4 lignes) :** `anon_execute = false`, `authenticated_execute = false`, `service_role_execute = true`.

**Critère d'échec :** toute ligne où `anon_execute` ou `authenticated_execute` est `true` → ne pas passer en production, investiguer (droits par défaut / autre migration / GRANT hors dépôt). Voir `docs/audit/REVOKE_ORDER_ANALYSIS.md` §5.

## 4. Test d'achat à refaire (sandbox)

1. Parcours client complet jusqu'au paiement (création commande + initialisation paiement) sur le sandbox.
2. Confirmer le paiement par le flux serveur normal (webhook/provider verify selon le provider de test) — **pas** d'appel RPC direct depuis le navigateur.
3. Vérifier : commande confirmée, paiement marqué payé, stock décrémenté une seule fois (idempotence), notifications créées/dispatchées selon le flux.
4. Vérifier (négatif, côté opérateur SQL/API avec rôle anon) : l'appel direct `confirm_full_payment` / `confirm_deposit_payment` / `restore_order_stock` / `release_expired_order_reservations` renvoie `42501 permission denied` pour `anon` et `authenticated`.
5. Si un mécanisme de libération de réservation expirée est ajouté plus tard, vérifier qu'il s'exécute avec `service_role` (la fonction est volontairement verrouillée).

## 5. Retour arrière

- **Préféré :** restaurer le snapshot/sauvegarde sandbox pris en §1.
- **SQL (dangereux, ré-expose l'anon)** : le script d'annulation exact est en commentaire dans `supabase/migrations/20261215120000_harden_rpc_privileges.sql`. Il ne doit être utilisé que sur un environnement non exposé et avec autorisation écrite.
- Après retour arrière, rejouer la requête §3 et consigner l'état.

## 6. Points ouverts (ne pas traiter dans cette migration)

- **`claim_pending_whatsapp_notifications` (P0 fonctionnel)** : la définition actuelle (dernière/unique dans `supabase/migrations/20260911130000_notification_dispatcher.sql`, identique dans `supabase/schema_prod_snapshot.sql`) contient `returning jsonb_agg(...) into v_rows` dans un `UPDATE` (lignes ~86-94 du fichier migration). En PostgreSQL, un agrégat dans `RETURNING` provoque l'erreur **42803** (« aggregate functions are not allowed in RETURNING ») → la RPC d'atomic claim est inutilisable en l'état. **Version corrigée écrite (non appliquée)** : `supabase/migrations/20261216120000_fix_claim_pending_whatsapp_notifications.sql` (agrégat déplacé hors du `RETURNING`, CTE `claimed` ; même sémantique de claim `FOR UPDATE SKIP LOCKED`).
- **`get_order_by_email`** : aucun contrôle d'abus/rate-limit côté base ; exposition et politique à décider (actuellement verrouillée service_role dans les migrations phase2, mais le modèle d'appel doit être confirmé).
- **`search_path` sur `confirm_full_payment` et `create_order_with_integer_xof_amounts`** : le signalement d'un `search_path` « mal écrit » n'a pas pu être reproduit à partir de la lecture statique — les définitions inspectées portent toutes `SET search_path = 'public, pg_temp'` : `supabase/migrations/20261119120000_round_deposits_to_xof_units.sql:18`, `supabase/migrations/20261124120000_full_payment_supplier_operations.sql:76` (create_order_with_integer_xof_amounts) et `:176` (confirm_full_payment), `supabase/migrations/20261130140000_phase3_business_invariants.sql:114` (confirm_full_payment), `supabase/schema_prod_snapshot.sql:642`. Si le signalement persiste, il faut une relecture des corps (références non qualifiées) pour confirmer un défaut réel ; aucune migration de correction n'a été écrite pour ce point.

## 7. Preuves / traçabilité

- Analyse d'ordre REVOKE/GRANT : `docs/audit/REVOKE_ORDER_ANALYSIS.md`.
- Audit final : `docs/audit/PHASE6_FINAL_AUDIT.md`.
- Aucune exécution SQL, aucune connexion distante, aucun secret manipulé par cet agent.
