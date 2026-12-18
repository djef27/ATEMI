# Analyse d'ordre REVOKE/GRANT vs chronologie des migrations

**Date :** 2026-12-15 · **Branche :** `redesign/beauty-store` · **Nature :** **lecture seule**
**Objectif :** (1) inventorier exactement chaque instruction REVOKE/GRANT des deux migrations cibles ;
(2) comparer avec l'ordre chronologique de **toutes** les migrations de `supabase/migrations` pour
détecter un `CREATE OR REPLACE FUNCTION` plus tardif qui remettrait des droits par défaut.

## 0. Méthode et limites (à lire avant d'utiliser ce document)

- **Aucun SQL n'a été exécuté.** Aucune connexion à un projet Supabase (production `hmjvjepmnvtoabddsxeu`
  ou sandbox `ktulbezgvsefmfsmqvdx`) n'a été établie. Tout ce qui suit vient de **lectures locales de
  fichiers** et de **recherches ripgrep locales** sur le dépôt.
- **Aucun secret, mot de passe ou clé n'est reproduit** dans ce document.
- Les deux migrations cibles portent elles-mêmes l'en-tête **« MIGRATION NON APPLIQUÉE »**
  (`20261130120000_phase2_rls_role_hardening.sql` lignes 1-9 ; `20261130140000_phase3_business_invariants.sql`
  lignes 1-5) : **l'état réel des privilèges en base est NON VÉRIFIÉ ici**. Les constats « droit conservé /
  perdu » sont des conclusions *sur le dépôt*, pas un état mesuré en base.
- Recherches utilisées (locales, sur `supabase/migrations` et le dépôt) :
  `GRANT/REVOKE` insensible à la casse, `CREATE FUNCTION`, `DROP FUNCTION`, `ALTER FUNCTION`,
  `ALTER DEFAULT PRIVILEGES`, et les noms de fonctions cibles.

---

## 1. Inventaire exact des instructions des deux migrations cibles

### 1.1 `supabase/migrations/20261130120000_phase2_rls_role_hardening.sql`

| Ligne | Instruction exacte | Fonction / objet concerné | Effet |
|---|---|---|---|
| 70 | `REVOKE ALL ON FUNCTION public.enforce_profiles_role_guard() FROM PUBLIC, anon, authenticated;` | `enforce_profiles_role_guard()` | retire EXECUTE à PUBLIC/anon/authenticated |
| 71 | `GRANT EXECUTE ON FUNCTION public.enforce_profiles_role_guard() TO service_role;` | idem | service_role seul |
| 91 *(dans `DO $phase2$`)* | `EXECUTE 'REVOKE UPDATE (role, is_active) ON public.profiles FROM PUBLIC, anon, authenticated';` | **table** `public.profiles` (colonnes) — hors périmètre « fonction », listé pour mémoire | retrait UPDATE sur 2 colonnes |
| 123 | `REVOKE ALL ON FUNCTION public.assert_server_only_context() FROM PUBLIC, anon, authenticated;` | `assert_server_only_context()` | idem |
| 124 | `GRANT EXECUTE ON FUNCTION public.assert_server_only_context() TO service_role;` | idem | service_role seul |
| 131-132 *(sous `IF to_regprocedure('public.confirm_deposit_payment(uuid, text, text)') IS NOT NULL THEN`)* | `REVOKE ALL ON FUNCTION public.confirm_deposit_payment(uuid, text, text)` / `FROM PUBLIC, anon, authenticated;` | `confirm_deposit_payment(uuid,text,text)` | idem |
| 133-134 | `GRANT EXECUTE ON FUNCTION public.confirm_deposit_payment(uuid, text, text)` / `TO service_role;` | idem | service_role seul |
| 180 | `REVOKE ALL ON FUNCTION public.assert_delivery_status_caller(uuid) FROM PUBLIC, anon, authenticated;` | `assert_delivery_status_caller(uuid)` | idem |
| 181 | `GRANT EXECUTE ON FUNCTION public.assert_delivery_status_caller(uuid) TO service_role;` | idem | service_role seul |
| 186-187 *(sous garde `to_regprocedure('public.update_delivery_status(uuid, public.delivery_status, text)')`)* | `REVOKE ALL ON FUNCTION public.update_delivery_status(uuid, public.delivery_status, text)` / `FROM PUBLIC, anon, authenticated;` | `update_delivery_status(uuid, delivery_status, text)` | idem |
| 188-189 | `GRANT EXECUTE ON FUNCTION public.update_delivery_status(uuid, public.delivery_status, text)` / `TO service_role;` | idem | service_role seul |
| 234 *(boucle dynamique `DO $phase2$`, noms listés lignes 221-228)* | `EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig_ident);` | **toutes signatures trouvées** de : `confirm_deposit_payment`, `update_delivery_status`, `get_order_by_email`, `prepare_order_notifications`, `prepare_vendor_order_notification`, `prepare_admin_order_notification`, `create_delivery_when_ready`, `trigger_order_notifications` (lignes 221-228) | idem, sur toutes les signatures réellement présentes dans `pg_proc` |
| 235 | `EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_sig_ident);` | idem | service_role seul |
| — *(assertions lignes 239-259)* | `RAISE EXCEPTION 'Privilège client résiduel sur %', v_sig_types;` | idem | **fail-loud** : la migration échoue si un droit client subsiste |
| 298 *(boucle `WHERE n.nspname = 'public' AND p.proname = 'create_order' AND p.pronargs = 10`, lignes 293-295)* | `EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_sig);` | toute signature `create_order` **à 10 arguments** | idem |
| 299 | `EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_sig);` | idem | service_role seul |
| 378-379 *(sous `IF to_regprocedure('public.get_order_by_email(text, text)') IS NOT NULL THEN`)* | `REVOKE ALL ON FUNCTION public.get_order_by_email(TEXT, TEXT)` / `FROM PUBLIC, anon, authenticated;` | `get_order_by_email(text,text)` | idem |
| 380-381 | `GRANT EXECUTE ON FUNCTION public.get_order_by_email(TEXT, TEXT)` / `TO service_role;` | idem | service_role seul |

### 1.2 `supabase/migrations/20261130140000_phase3_business_invariants.sql`

| Ligne | Instruction exacte | Fonction concernée | Effet |
|---|---|---|---|
| 97-98 | `REVOKE ALL ON FUNCTION public.create_order_with_country(uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text, text)` / `FROM PUBLIC, anon, authenticated;` | `create_order_with_country` (13 args) | retire EXECUTE aux rôles clients |
| 99-100 | `GRANT EXECUTE ON FUNCTION public.create_order_with_country(uuid, text, text, text, text, text, uuid, boolean, text, jsonb, text, text, text)` / `TO service_role;` | idem | service_role seul |
| 317-318 | `REVOKE ALL ON FUNCTION public.confirm_full_payment(uuid, text, text)` / `FROM PUBLIC, anon, authenticated;` | `confirm_full_payment(uuid,text,text)` | idem |
| 319-320 | `GRANT EXECUTE ON FUNCTION public.confirm_full_payment(uuid, text, text)` / `TO service_role;` | idem | service_role seul |
| **416-417** | `GRANT EXECUTE ON FUNCTION public.get_order_receipt(text, uuid)` / `TO anon, authenticated, service_role;` | `get_order_receipt(text,uuid)` | **GRANT explicite aux rôles clients — volontaire** (reçu public par `tracking_token`) |
| **418-419** | `REVOKE ALL ON FUNCTION public.get_order_receipt(text, uuid)` / `FROM PUBLIC;` | idem | retire le droit PUBLIC *après* le GRANT : les droits **individuels** `anon`/`authenticated` accordés lignes 416-417 **subsistent** (un `REVOKE ... FROM PUBLIC` n'efface pas une ligne d'ACL nominative) |
| 542-543 | `REVOKE ALL ON FUNCTION public.restore_order_stock(uuid)` / `FROM PUBLIC, anon, authenticated;` | `restore_order_stock(uuid)` | retire EXECUTE aux rôles clients |
| 544-545 | `GRANT EXECUTE ON FUNCTION public.restore_order_stock(uuid)` / `TO service_role;` | idem | service_role seul |
| 601-602 | `REVOKE ALL ON FUNCTION public.release_expired_order_reservations()` / `FROM PUBLIC, anon, authenticated;` | `release_expired_order_reservations()` | idem |
| 603-604 | `GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations()` / `TO service_role;` | idem | service_role seul |

### 1.3 Récapitulatif : dernière instruction de droits **dans les deux fichiers cibles**

| Fonction | Dernier REVOKE (fichier:ligne) | Dernier GRANT (fichier:ligne) | Résultat attendu si les fichiers sont appliqués |
|---|---|---|---|
| `enforce_profiles_role_guard()` | phase2 :70 | phase2 :71 | service_role uniquement |
| `assert_server_only_context()` | phase2 :123 | phase2 :124 | service_role uniquement |
| `confirm_deposit_payment(uuid,text,text)` | phase2 :131-132 **et** boucle :234 | phase2 :133-134 **et** boucle :235 | service_role uniquement |
| `assert_delivery_status_caller(uuid)` | phase2 :180 | phase2 :181 | service_role uniquement |
| `update_delivery_status(uuid,delivery_status,text)` | phase2 :186-187 **et** boucle :234 | phase2 :188-189 **et** boucle :235 | service_role uniquement |
| `get_order_by_email(text,text)` | phase2 :378-379 **et** boucle :234 | phase2 :380-381 **et** boucle :235 | service_role uniquement |
| `prepare_order_notifications(uuid)` | phase2 boucle :234 | phase2 boucle :235 | service_role uniquement |
| `prepare_vendor_order_notification(uuid,uuid)` | phase2 boucle :234 | phase2 boucle :235 | service_role uniquement |
| `prepare_admin_order_notification(uuid)` | phase2 boucle :234 | phase2 boucle :235 | service_role uniquement |
| `create_delivery_when_ready()` | phase2 boucle :234 | phase2 boucle :235 | service_role uniquement |
| `trigger_order_notifications()` | phase2 boucle :234 | phase2 boucle :235 | service_role uniquement |
| `create_order` **10 args** | phase2 :298 | phase2 :299 | service_role uniquement (**signature déjà absente**, voir §4.2) |
| `create_order_with_country` (13 args) | phase3 :97-98 | phase3 :99-100 | service_role uniquement |
| `confirm_full_payment(uuid,text,text)` | phase3 :317-318 | phase3 :319-320 | service_role uniquement |
| `restore_order_stock(uuid)` | phase3 :542-543 | phase3 :544-545 | service_role uniquement |
| `release_expired_order_reservations()` | phase3 :601-602 | phase3 :603-604 | service_role uniquement |
| `get_order_receipt(text,uuid)` | phase3 :418-419 (`FROM PUBLIC`) | phase3 :416-417 (`anon, authenticated, service_role`) | **anon + authenticated + service_role** (RPC public par conception) |

---

## 2. Chronologie complète des 50 migrations de `supabase/migrations`

Ordre croissant du nom de fichier (identique à l'ordre d'application `supabase db`).
Colonne « Événement » = uniquement ce qui touche une fonction du §1 (création, drop, GRANT, REVOKE).

| # | Migration | Événement pertinent (lignes) |
|---:|---|---|
| 1 | `20260827180000_remote_baseline.sql` | — (aucun GRANT/REVOKE/CREATE de fonction cible relevé) |
| 2 | `20260827190000_security_hardening.sql` | L9-25 `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` sur `confirm_deposit_payment`, `prepare_order_notifications`, `prepare_vendor_order_notification`, `prepare_admin_order_notification`, `create_delivery_when_ready`, `trigger_order_notifications` ; L31-41 `GRANT ... TO service_role` |
| 3 | `20260828100000_fix_missing_rls_policies.sql` | — (policies) |
| 4 | `20260828200000_idempotency_keys.sql` | L144-150 verrouillage des 3 fonctions d'idempotency (hors périmètre §1) |
| 5 | `20260828210000_rls_financial_fixes.sql` | — (hors périmètre) |
| 6 | `20260828220000_security_definer_grants.sql` | L52-53 `REVOKE ... create_order(10 args) FROM PUBLIC` ; **L54-55 `GRANT ... TO anon, authenticated, service_role`** (exposition à l'époque, antérieure aux 2 fichiers cibles) |
| 7 | `20260828230000_fix_concurrency.sql` | L12 `DROP FUNCTION IF EXISTS ... confirm_deposit_payment(uuid, text, text)` ; L14 recréation ; L311-314 `REVOKE ... FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role` |
| 8 | `20260829000000_product_media_upload.sql` | — |
| 9 | `20260831000000_deposit_rate_per_product.sql` | — |
| 10 | `20260831010000_update_create_order_deposit_rate.sql` | L5 `CREATE OR REPLACE FUNCTION public.create_order(` (ACL conservée à l'époque) |
| 11 | `20260831100000_product_trash_and_media_type.sql` | — |
| 12 | `20260831200000_fix_create_order_ambiguity.sql` | L13 `DROP FUNCTION IF EXISTS public.create_order(text,text,text,text,jsonb,text,uuid,boolean,text,uuid)` (variante texte) |
| 13 | `20260901000000_schema_alignment.sql` | — |
| 14 | `20260901120000_seed_categories.sql` | — (seed) |
| 15 | `20260901130000_deposit_rate_and_guest_checkout.sql` | L16 `CREATE OR REPLACE ... create_order` ; L424 `CREATE OR REPLACE ... get_order_by_email` ; **L452 `GRANT EXECUTE ... get_order_by_email(T,T) TO anon, authenticated;`** ; L453 `DROP FUNCTION IF EXISTS public.create_order(uuid,text,text,text,text,text,uuid,boolean,text,jsonb)` (**la signature 10 args disparaît ici**) |
| 16 | `20260902100000_fix_delivery_balance_check_constraint.sql` | L9 `CREATE OR REPLACE ... create_order` |
| 17 | `20260902110000_add_payment_url_column.sql` | — |
| 18 | `20260903_content_engine.sql` | — |
| 19 | `20260904100000_fix_security_cleanup_and_search_path.sql` | L8-12 `cleanup_expired_trash_products` (hors périmètre §1) |
| 20 | `20260904200000_add_is_active_and_seed_delivery_zones.sql` | — |
| 21 | `20260905100000_add_receipt_number_to_orders.sql` | — |
| 22 | `20260907120000_add_customer_notification_and_fix_trigger.sql` | L35 `REVOKE ALL ... trigger_order_notifications() FROM PUBLIC, anon, authenticated` ; L57 `DROP ... confirm_deposit_payment` ; L59 recréation ; L409-412 `REVOKE ... FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role` |
| 23 | `20260907130000_add_notification_delivered_status.sql` | — |
| 24 | `20260909160000_fix_orders_rls_and_service_role.sql` | L17-18 GRANT **table** (`orders`, `payments`) — hors périmètre fonctions |
| 25 | `20260911100000_payment_provider_traceability.sql` | — |
| 26 | `20260911120000_payment_provider_and_sync.sql` | L22-23 `DROP` des anciennes signatures `create_order` 10 et 11 args ; L25 recréation 12 args ; **L443 `GRANT ... create_order(12) TO anon, authenticated, service_role`** + L444 `REVOKE ... FROM PUBLIC` (droit individuel anon subsistant à ce stade) ; L450 `CREATE OR REPLACE get_order_receipt` ; L543-544 `GRANT get_order_receipt TO anon, authenticated, service_role` + `REVOKE ... FROM PUBLIC` |
| 27 | `20260911130000_notification_dispatcher.sql` | L100-101 `claim_pending_whatsapp_notifications` (hors périmètre §1) |
| 28 | `20260911140000_notification_dispatch_index.sql` | — (index) |
| 29 | `20260924000000_delivery_zones_benin_v2.sql` | — (données) |
| 30 | `20260930000000_create_order_and_rls_hardening.sql` | L99-100 `order_has_vendor_items` (hors périmètre §1) ; L167 `CREATE OR REPLACE create_order` ; **L666 `GRANT ... create_order(12) TO anon, authenticated, service_role`** + L667 `REVOKE ... FROM PUBLIC` |
| 31 | `20261002190000_unique_provider_payment_reference.sql` | — |
| 32 | `20261009190000_restrict_order_rpc_execution.sql` | L3-8 `REVOKE ALL ... create_order(12) FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role` (+ assertions L15-30) ; L50-51 `get_my_vendor_id` (hors périmètre §1) |
| 33 | `20261011120000_restrict_order_email_recovery.sql` | L48-51 `REVOKE ALL ... get_order_by_email FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role` |
| 34 | `20261013100000_scope_orders_vendor_read_to_authenticated.sql` | — (RLS) |
| 35 | `20261017120000_harden_security_definer_search_path.sql` | L57 `ALTER FUNCTION %s SET search_path = %L` en boucle (n'affiche pas les droits — `ALTER ... SET` ne touche pas aux ACL) |
| 36 | `20261018130000_allow_nullable_delivery_for_pickup.sql` | — |
| 37 | `20261018140000_generic_order_rpc_error_messages.sql` | L15 `CREATE OR REPLACE ... get_order_receipt` (ACL conservée) |
| 38 | `20261108140000_normalize_delivery_zone_duplicates.sql` | — (données) |
| 39 | `20261119120000_round_deposits_to_xof_units.sql` | L1 `CREATE OR REPLACE create_order_with_integer_xof_amounts` + L105-113 `ALTER ... OWNER` / `REVOKE` / `GRANT` (fonction appelée par phase3 mais non révoquée par les 2 fichiers cibles) |
| 40 | `20261120100000_expose_payment_status_to_order_receipt.sql` | L3 `CREATE OR REPLACE get_order_receipt` ; L98-101 `GRANT ... TO anon, authenticated, service_role` puis `REVOKE ... FROM PUBLIC` |
| 41 | `20261124120000_full_payment_supplier_operations.sql` | L168 `CREATE OR REPLACE confirm_full_payment` ; **L309-310 `REVOKE ALL ... confirm_full_payment FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role`** |
| **42** | **`20261130120000_phase2_rls_role_hardening.sql`** | **★ cible 1 — voir §1.1** |
| **43** | **`20261130131000_phase2_payment_invariants.sql`** | **L8 `CREATE OR REPLACE FUNCTION "public"."confirm_deposit_payment"(` (réécriture complète du corps, sans garde `assert_server_only_context`)** ; L311 `ALTER ... OWNER TO "postgres"` ; **L313-316 `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role`** |
| **44** | **`20261130140000_phase3_business_invariants.sql`** | **★ cible 2 — voir §1.2** |
| 45 | `20261201090000_biz005_create_order_distinct_vendors.sql` | L21 `CREATE OR REPLACE FUNCTION public.create_order(` (12 args) ; **L527-532 `REVOKE ALL ... create_order(12) FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role`** + assertions L534-552 |
| 46 | `20261201100000_ux35_product_sales_counts.sql` | L27 création `product_sales_counts(uuid[])` ; L50-51 `revoke ... from public` puis `grant execute ... to anon, authenticated, service_role` (nouvelle fonction, hors périmètre §1) |
| 47 | `20261205090000_fix_order_payment_jsonb_type.sql` | L30 `EXECUTE replace(v_definition, ...)` : rejoue la définition capturée par `pg_get_functiondef` de `create_order_with_integer_xof_amounts` → équivalent `CREATE OR REPLACE` (ACL conservée ; commentaire L2-3 : « Preserve the deployed RPC body and privileges ») |
| 48 | `20261206100000_saspay_checkout_sessions.sql` | L32-33 `REVOKE/GRANT` sur la **table** `saspay_checkout_sessions` (hors périmètre fonctions) |
| 49 | `20261212120000_cosmetic_catalog.sql` | L143/L335 création de 2 déclencheurs ; L168/L346 `REVOKE ALL ... FROM PUBLIC` (nouvelles fonctions, hors périmètre §1) ; L362-366 GRANT de **tables** |
| 50 | `20261213120000_product_featured_flag.sql` | — (aucun `FUNCTION`, `GRANT` ni `REVOKE` dans le fichier) |

---

## 3. Réponse à la question posée

### 3.1 Réponse courte

**Non.** Aucune migration postérieure à `20261130140000` ne rétablit de droits par défaut sur les
fonctions révoquées par les deux fichiers cibles. Les seuls `CREATE OR REPLACE` plus tardifs sur ces
fonctions sont :

| Fonction | `CREATE OR REPLACE` plus tardif | Ligne | Redonne-t-il des droits ? |
|---|---|---|---|
| `create_order` (12 args) | `20261201090000_biz005_create_order_distinct_vendors.sql` | L21 | **Non** — et la même migration **ré-applique** le verrouillage L527-532 (`FROM PUBLIC, anon, authenticated` → `TO service_role`), avec assertions L534-552 |
| `confirm_deposit_payment(uuid,text,text)` | `20261130131000_phase2_payment_invariants.sql` (après phase2 :120000, avant phase3 :140000) | L8 | **Non** pour les droits — L313-316 répète `REVOKE ... FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role`. **Oui, mais pour le corps** (voir §4.1) : la garde injectée par phase2 est écrasée |
| Toutes les autres fonctions du §1 (`confirm_full_payment`, `restore_order_stock`, `release_expired_order_reservations`, `create_order_with_country`, `get_order_receipt`, `update_delivery_status`, `get_order_by_email`, `prepare_*`, `create_delivery_when_ready`, `trigger_order_notifications`, `assert_*`, `enforce_profiles_role_guard`) | **aucun** | — | — |

### 3.2 Pourquoi un `CREATE OR REPLACE` ne peut pas, à lui seul, remettre des droits

- En PostgreSQL, `CREATE OR REPLACE FUNCTION` **conserve la ligne d'ACL existante** : il ne réinitialise
  pas les privilèges. Seul un `DROP FUNCTION` suivi d'une création remet les droits par défaut
  (`EXECUTE` accordé à `PUBLIC` par défaut, **plus** les droits accordés par `ALTER DEFAULT PRIVILEGES`).
- **Aucun `DROP FUNCTION` après les deux migrations cibles** dans `supabase/migrations` : les 6 seuls
  `DROP FUNCTION` du dossier sont `20260828230000` (L12), `20260831200000` (L13), `20260901130000` (L453),
  `20260907120000` (L57), `20260911120000` (L22, L23) — tous **antérieurs** à `20261130120000`.
- **Aucun `ALTER DEFAULT PRIVILEGES` dans `supabase/migrations`** (recherche insensible à la casse sur le
  dossier : 0 correspondance). Donc aucune migration ne re-déclare de privilège par défaut sur les
  fonctions du schéma `public`.
- **Aucun `GRANT` vers `anon`/`authenticated` après `20261130140000`** sur les fonctions du §1 : les
  seuls `GRANT` postérieurs sont `20261201090000` L530-532 (`create_order` → `service_role` seul) et
  `20261201100000` L51 (`product_sales_counts`, fonction nouvelle et hors périmètre).
- `ALTER FUNCTION ... OWNER TO` (phase3 L95, L316, L541, L600 ; `20261130131000` L311) ne réinitialise
  pas les ACL non plus.

**Conclusion : sur le dépôt, l'ordre des instructions est cohérent et le dernier état voulu est
« service_role seul » pour toutes les fonctions du §1 sauf `get_order_receipt` (exposé volontairement).**

---

## 4. Constats secondaires découverts pendant l'analyse

### 4.1 `20261130131000` écrase la garde `assert_server_only_context()` injectée par phase2

- `20261130120000` §H (lignes 414-446) récupère le corps de `confirm_deposit_payment` via
  `pg_get_functiondef` et y injecte `PERFORM public.assert_server_only_context();`.
- `20261130131000` L8 fait un `CREATE OR REPLACE FUNCTION "public"."confirm_deposit_payment"(` avec un
  corps complet écrit en dur. Recherche du motif `assert_server_only_context|auth.uid|service_role|jwt`
  dans ce fichier : **1 seule correspondance, la ligne 316 (`TO service_role;`)** → le corps de L8 ne
  contient **aucune** garde.
- Conséquence : si les deux fichiers s'appliquent dans l'ordre chronologique, **les droits d'exécution
  restent verrouillés (L313-316), mais le contrôle « appel réservé au contexte serveur » disparait du
  corps**. Aucune migration ultérieure ne ré-injecte la garde (recherche `assert_server_only_context` :
  uniquement dans `20261130120000`).
- **NON VÉRIFIÉ en base** (aucune connexion) : à contrôler avec `pg_get_functiondef` sur la base cible.

### 4.2 La cible `create_order` 10 arguments de phase2 §E ne peut plus matcher

- phase2 filtre sur `p.pronargs = 10` (lignes 293-295).
- La signature 10 args `create_order(uuid,text,text,text,text,text,uuid,boolean,text,jsonb)` a été
  **supprimée** en `20260901130000` L453, et `20260911120000` L22-23 a dropé les variantes 10 et 11 args.
- Donc au moment de phase2, la boucle §E trouve normalement **0 fonction** (`RAISE NOTICE 'Anciennes
  create_order (10 arguments) verrouillées : %', v_count` → `0`). Ce n'est pas un défaut de droits, mais
  le verrouillage effectif de `create_order` repose sur `20261009190000` L3-8 puis `20261201090000` L527-532.

### 4.3 `get_order_receipt` : exposure voulue, pas une fuite

`20261130140000` L416-417 accorde explicitement `anon` + `authenticated`, puis L418-419 ne retire que
`PUBLIC`. L'ordre compte : le droit individuel `anon` survit au `REVOKE ... FROM PUBLIC`. C'est cohérent
avec les migrations antérieures (`20260911120000` L543, `20261120100000` L98) et avec l'usage (reçu
consultable avec `order_number` + `tracking_token`).

---

## 5. Lecture de l'anomalie sandbox (hypothèses — **NON VÉRIFIÉES**, aucune connexion effectuée)

Contexte fourni : sur `ktulbezgvsefmfsmqvdx`, `confirm_full_payment`, `confirm_deposit_payment` et
`restore_order_stock` étaient exécutables en anon malgré les REVOKE des fichiers ci-dessus ; un REVOKE
manuel a corrigé (retour `permission denied` / `42501`).

D'après le dépôt, **les deux migrations cibles ne peuvent pas être la cause** (leur dernier état est
verrouillé, §3) et **aucune migration ultérieure ne rouvre ces droits**. Il reste trois mécanismes
documentés dans le dépôt, tous **hors** de `supabase/migrations` :

| # | Mécanisme (fichier : lignes) | Pourquoi il peut exposer en anon |
|---|---|---|
| H1 | `remote_schema_backup.sql` **L3466-3566** : après `REVOKE ... FROM PUBLIC`, des **`GRANT ALL ... TO "anon"` et `TO "authenticated"` explicites** sur `confirm_deposit_payment` (L3467-3468), `create_order` (L3480-3481), `create_delivery_when_ready` (L3473-3474), `prepare_admin_order_notification` (L3536-3537), `prepare_order_notifications` (L3543-3544), `prepare_vendor_order_notification` (L3550-3551), `trigger_order_notifications` (L3557-3558), `update_delivery_status` (L3564-3565), `get_my_vendor_id` (L3497-3498) | si ce dump distant a été rejoué (en tout ou en partie) **après** les migrations phase2/3, il **ré-acorde** explicitement `anon` sur ces fonctions |
| H2 | `remote_schema_backup.sql` **L3650-3653** et `supabase/schema_prod_snapshot.sql` **L5255-5258** : `ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";` (+ `authenticated`) | **toute fonction créée après** (création simple, ou `CREATE OR REPLACE` sur une fonction absente) reçoit `EXECUTE` pour `anon` **automatiquement**, sans aucune ligne `GRANT` visible dans le script. C'est le mécanisme de « droits par défaut » le plus probable : le `REVOKE` qui suit dans les migrations phase2/3 est alors **indispensable** — s'il n'a pas été exécuté (fichier appliqué partiellement, bloc copié-collé seul dans l'éditeur SQL), la fonction reste appelable en anon |
| H3 | En-têtes des deux fichiers cibles : **« MIGRATION NON APPLIQUÉE »** (phase2 L1-9, phase3 L1-5) + `PHASE6_FINAL_AUDIT.md` §4 (« Sandbox Supabase local impossible… baseline vide ») | les migrations n'ont tout simplement **jamais été appliquées** sur le sandbox : les fonctions y ont été créées par un autre chemin (snapshot/backup/éditeur) qui n'a pas rejoué les REVOKE |

**Cohérence interne :** H3 est la seule hypothèse compatible avec les trois observations simultanées
(`confirm_full_payment` **et** `restore_order_stock` — qui n'existent que dans `20261124120000` et phase3,
tous deux dotés d'un `REVOKE` inconditionnel — exposés en anon). Si phase3 avait été appliqué, ces deux
fonctions étaient révoquées. Le constat inverse (anon autorisé) implique que **la partie REVOKE de
phase3 n'a jamais tourné sur ce sandbox**, ou qu'un `GRANT`/création ultérieure hors dépôt a suivi
(H1/H2). **Tout cela reste NON VÉRIFIÉ sans lecture du catalogue de privileges sur le sandbox.**

---

## 6. Vérifications restantes (à exécuter par l'opérateur, **non exécutées ici**)

Requêtes **lecture seule** à lancer sur le sandbox (puis sur la production, quand autorisée) pour trancher :

```sql
-- 1) État réel des droits sur les 3 fonctions testées
SELECT p.oid::regprocedure AS fonction,
       pg_get_userbyid(p.proowner) AS proprietaire,
       has_function_privilege('anon', p.oid, 'EXECUTE')       AS anon_peut,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_peut,
       has_function_privilege('service_role', p.oid, 'EXECUTE')  AS service_peut,
       p.proacl
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('confirm_full_payment','confirm_deposit_payment','restore_order_stock',
                    'release_expired_order_reservations','create_order_with_country',
                    'confirm_deposit_payment','update_delivery_status','get_order_by_email');

-- 2) Existe-t-il des GRANT nominatifs vers anon/authenticated ? (détecte H1)
SELECT n.nspname||'.'||p.proname AS fonction, a.grantee::regrole AS role_accorde,
       a.privilege_type
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, '{}')) a
WHERE n.nspname = 'public' AND a.privilege_type = 'EXECUTE'
  AND a.grantee::regrole::text IN ('anon','authenticated')
ORDER BY 1;

-- 3) Privilèges par défaut actifs ? (détecte H2)
SELECT defaclrole::regrole AS role, defaclnamespace::regnamespace AS schema,
       defaclobjtype, defaclacl
FROM pg_default_acl;

-- 4) La garde de phase2 est-elle encore dans le corps de confirm_deposit_payment ? (§4.1)
SELECT pg_get_functiondef('public.confirm_deposit_payment(uuid,text,text)'::regprocedure)
       LIKE '%assert_server_only_context%' AS garde_presente;
```

Aucune de ces requêtes n'a été exécutée dans le cadre de cette analyse (lecture seule sur fichiers).
