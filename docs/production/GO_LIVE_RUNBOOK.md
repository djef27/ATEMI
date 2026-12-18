# GO_LIVE_RUNBOOK — Mise en production Atémi (documents uniquement, rien n'est exécuté par l'agent)

> **Statut :** procédure à exécuter par l'opérateur (toi), dans l'ordre, uniquement après ton autorisation explicite à chaque étape marquée 🔒.
> **2026-12-16 :** les étapes **1** (dérogation dump manuel), **2**, **4** et **6** ont été
> exécutées avec l'autorisation explicite du propriétaire — preuves dans
> `docs/audit/AUDIT_REMOTE_VERIFICATION_20261216.md` (§5, §9 et §10). Étapes 2 et 3
> précédemment. Les étapes 5 (vérifiée), 7, 8, 9 et 10 restent en cours / verrouillées.

## Vue d'ensemble

| # | Étape | Autorisation |
|---|---|---|
| 1 | Sauvegarde Supabase production vérifiée (+ test de restauration) | ✅ dérogation dump manuel (2026-12-16, §10.1) |
| 2 | Revue RLS (policies des tables existantes + nouvelles) | ✅ exécutée (2026-12-16) |
| 3 | Dry-run migrations additives sur projet sandbox cloné | ✅ exécutée (2026-12-16) |
| 4 | Application des migrations additives en production | ✅ exécutée (2026-12-16, §10.2) |
| 5 | Variables d'environnement Production Vercel (`ENV_CHECKLIST.md`) | ✅ vérifiée (2026-12-16, §10.3) — `BREVO_API_KEY`/`EMAIL_FROM_*`/`SASPAY_*` restent à définir aux étapes 7/8 |
| 6 | Déploiement Production Vercel depuis `redesign/beauty-store` (ou branche promue) | ✅ exécutée (2026-12-16, `vercel deploy --prod`) |
| 7 | DNS du domaine vers Vercel | 🔒 |
| 8 | Activation paiement (sandbox puis live, `PAYMENT_ACTIVATION_CHECKLIST.md`) | 🔒 |
| 9 | Vérifications post-déploiement (parcours clés, erreurs, paiements de test sandbox) | 🔄 2e passage 2026-12-17 (§10.6) — HTTP/logs/sitemap OK ; navigateur + perf restent (skill `browser` indisponible) |
| 10 | Rollback si critères déclenchés (`MONITORING_AND_ROLLBACK.md`) | 🔒 |

## 1. Sauvegarde Supabase 🔒 — ✅ 2026-12-16 (dérogation motivée, §10.1 de l'addendum)

> **Plan Free** : aucun backup managé possible (dashboard : *« Free Plan does not include
> project backups »*). Avec l'accord du propriétaire, remplaçé par un **dump manuel +
> restauration testée**.

1. Console Supabase → projet production → Database → Backups : vérifier la présence d'un backup récent (horodatage ≤ 24 h) et lancer un backup manuel daté.
2. Restaurer ce backup sur un projet jetable (ou réplique) et vérifier : nombre de lignes `products`/`orders`/`payments`, connexion avec la clé anon du projet restauré sur une page de test.
3. **Critère de passage :** restauration testée avec succès et notée (date, projet jetable, résultat des comptages). Sans restauration testée, ne pas continuer.

> **Résultat :** `supabase db dump --linked` (structure : 25 tables) + `--data-only`
> (21 INSERT) → restauration dans le schéma dédié `backup_test` du sandbox →
> **compteurs identiques** : products 14, orders 55, payments 55, profiles 4,
> order_items 56, categories 10. Fichier mot de passe supprimé après usage,
> `/backups/` gitignoré. **Le plan Free reste sans backup automatique** — à corriger
> (upgrade Pro ou dump manuel daté) avant toute prochaine opération à risque.

## 2. Revue RLS 🔒 — ✅ exécutée le 2026-12-16 (détails §5 de l'addendum d'audit)

1. `supabase migration list` (projet lié en lecture) : comparer l'ordre distant aux fichiers `supabase/migrations/` — arbitrer toute migration « non appliquée » antérieure avant d'en ajouter.
2. Pour chaque table concernée (`products`, `orders`, `payments`, `brands`, `category_attributes`, `attribute_values`, `product_attribute_values`, `product_variants`, `product_reviews`, `product_delivery_zones`, `saspay_checkout_sessions`), afficher les policies via `pg_policies` et vérifier : RLS activée, lecture anon limitée (marques actives, attributs, variantes actives de produits actifs non supprimés, avis `approved` uniquement), écritures admin ou vendeur propriétaire (`is_admin()`, `get_my_vendor_id()` — signatures à confirmer en production).
3. Vérifier les GRANT : `anon`/`authenticated` en lecture seule sur le périmètre public, aucune écriture anon.

> **Résultat :** 25/25 tables RLS on, 0 policy d'écriture anon, 14 policies `is_admin()`,
> 10 `service_role`, vendeur `get_my_vendor_id()`, client `auth.uid()`. Réserve notée :
> GRANT `anon` INSERT/UPDATE/DELETE sur 21 tables (effet nul tant que RLS est actif ;
> remédiation `REVOKE` = écriture prod → étape 4, non autorisée).

## 3. Dry-run migrations (sandbox) 🔒 — ✅ exécutée le 2026-12-16 (détails §9 de l'addendum d'audit)

Ordre figé (voir `docs/design/PRODUCTION_MIGRATION_PLAN.md`) :

1. `20261206100000_saspay_checkout_sessions.sql` (table sessions SasPay — prérequis paiement).
2. `20261212120000_cosmetic_catalog.sql` (modèle cosmétique additif).

Sur un projet sandbox cloné de la production : appliquer dans l'ordre, puis rejouer les vérifications du plan (rôles anon/authenticated/service_role, trigger avis « achat vérifié », refus d'insertion divergente). `supabase db lint` sans erreur bloquante.

> **Résultat (sandbox `ktulbezgvsefmfsmqvdx`, canal `db query --linked`) :**
> `db push --dry-run` → 52 migrations, `upToDate:false` ; **5/5 migrations additives
> appliquées avec EXIT=0** (SasPay vérifiée 12/12 critères, catalogue cosmétique + `featured`,
> durcissement RPC no-op `anon=0/4`, fix WhatsApp) ; `db lint --fail-on error` → **EXIT=0** ;
> appel `claim_pending_whatsapp_notifications(1)` → `[]` ; test RLS vivant (divergent refusé
> `42501`, insertion légitime OK, `approved` forcé refusé `42501`) ; trigger avis validé sur
> ses 2 branches (`delivered→true`, `pending_payment→false`). **Bug 0A000** découvert puis
> corrigé dans `20261216120000` (§9.4). Étape 4 exécutée le même jour → voir §10.2.

## 4. Application en production 🔒 — ✅ exécutée le 2026-12-16 (détails §10.2 de l'addendum)

```bash
supabase link --project-ref <PROD_REF>   # après autorisation explicite uniquement
supabase migration list                  # contrôle d'ordre avant push
supabase db push                         # 20261206100000 puis 20261212120000
```

Vérifications post-application : mêmes requêtes que le dry-run (§3), plus smoke test de l'application Preview pointant sur la production (lecture catalogue, fiche avec overlay cosmétique vide = dégradation propre).

> **Résultat :** `migration list` → 47 appliquées + 5 en attente (aucune orpheline) ;
> `db push --dry-run` → les 5 fichiers dans l'ordre ; **`db push` → EXIT=0, 5/5
> appliquées** ; registre final **52/52, 0 en attente** ; `db lint --fail-on error`
> → **EXIT=0** ; structurelle 10/10 (8 tables cibles, 4 colonnes `products`, RLS 8/8,
> 5 policies avis, trigger présent, fonction WhatsApp `anon=false/svc=true`, SasPay
> sans accès anon) ; recette vivante : divergent `REFUSE(42501)`, auto-approuvé
> `REFUSE(42501)`, insertion légitime OK, nettoyage `avant=0/après=0` (zéro trace) ;
> trigger avis : branche `true` **SKIP** (données : 54 `pending_payment` + 1
> `confirmed` sans client) — branche `true` prouvée sur sandbox.

## 5. Variables d'environnement Production 🔒 — ✅ vérifiée le 2026-12-16

Suivre `ENV_CHECKLIST.md` : toutes les variables requises définies pour l'environnement **Production** Vercel (et pas seulement Preview), valeurs jamais affichées dans les logs/tickets.

> **Résultat :** 34 variables en Production (`vercel env ls production`, valeurs
> jamais affichées) — **aucun requis de la checklist absent**, **aucune variable
> sandbox interdite présente**. Restent à définir aux étapes 7/8 : `BREVO_API_KEY`,
> `EMAIL_FROM_ADDRESS`/`EMAIL_FROM_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `SASPAY_*`
> (volontairement absentes jusqu'à l'activation paiement).

## 6. Déploiement Production 🔒 — ✅ exécuté le 2026-12-16 (stratégie choisie : CLI)

1. Promouvoir la branche `redesign/beauty-store` (ou merger vers la branche de production du projet) — jamais de force-push.
2. Vercel → Deployments → vérifier le build vert, puis `Promote to Production` (ou attendre le déploiement automatique de la branche de production).
3. Noter l'URL de déploiement production et l'artefact/commit déployé.

> **Exécution :** stratégie choisie par le propriétaire : `vercel deploy --prod` depuis
> `redesign/beauty-store` (et non merge git) — CLI authentifiée, projet lié
> (`prj_OaAMFlwmx2PDZJnaGWxKZ4IAXNTP`), upload 4.6 MB, `target: production`.
> 1er déploiement `dpl_7wbu6hEupSJsDLPABcsuAkYNynx4` → build `Ready` ;
> 2e déploiement après correction de 2 variables d'env (§10.4)
> `dpl_2AHa2pxrc3kcFcwtMMGy6ScUG2w4` → **`Ready`**. Alias de production :
> `https://ecommerce-boutique-atemi1.vercel.app` (et `ecommerce-boutique-pi.vercel.app`).
> ⚠️ Les commits locaux ne sont **pas encore poussés** sur GitHub — à faire
> (jamais de force-push).

## 7. DNS 🔒

1. Chez le registrar : enregistrer les DNS du domaine vers Vercel (CNAME/ALIAS selon le type apex/sous-domaine choisi dans le dashboard Vercel → Domains).
2. Attendre la propagation et l'émission du certificat (dashboard Vercel → domaine « Valid »).
3. Vérifier `https://<domaine>/` sert l'application (pas de page registrar/constructeur).

## 8. Activation paiement 🔒

Suivre `PAYMENT_ACTIVATION_CHECKLIST.md` : d'abord le sandbox complet (commande de test 200 XOF minimum, retours navigateur, webhooks signés, réconciliation), puis seulement le live avec les garde-fous décrits. Ne jamais activer le live sur la Preview.

## 9. Vérifications post-déploiement — 🔄 1er passage exécuté le 2026-12-16 (détails §10.4)

- Parcours clés sur le domaine réel : accueil, catalogue filtré, fiche, tiroir panier, checkout (mode sandbox ou mock selon l'étape d'activation), confirmation, suivi de commande.
- Console navigateur : 0 erreur d'hydratation, 0 erreur JS bloquante.
- Vercel → Logs : absence d'erreurs 5xx en régime normal sur 30 min.
- Supabase → Logs : absence d'erreurs RLS en masse sur le rôle anon.
- Mesures : rejouer la recette moble throttlé (CLS ≤ 0,1 attendu, LCP documenté Phase 4/5).

> **Résultat du 1er passage (HTTP, alias de production) :** `/`, `/products`,
> `/cart`, `/login`, `/sitemap.xml` (18 URLs sur le bon domaine), `/robots.txt`,
> `/api/geography/countries` → **200** ; `/api/payment/methods?country=BJ` →
> **200 `saspay`** après correction de `PAYMENT_PROVIDER` ; `/api/products/stock`
> → 405 sur GET (route POST-only, normal). **Restent :** parcours navigateur
> complet (fiche, panier, checkout sandbox — bloqué tant que l'étape 8 n'est pas
> faite), console 0 erreur, logs 30 min, mesures perf, et **import du vrai
> catalogue** (la prod ne contient que 14 produits de test — voir §10.4).

> **Résultat du 2e passage (2026-12-17, détails §10.6) :**
> - **Clé `SUPABASE_SERVICE_ROLE_KEY` Production corrigée** (approuvée par
>   question) : `order_items` → **200** (était 401 `UNAUTHORIZED_INVALID_API_KEY`),
>   **19/19 requêtes edge en 200** sur 6 min, **0 `UNAUTHORIZED` en 30 min**,
>   0 erreur Vercel/Supabase. Rotation vers `sb_secret_` = tâche humaine.
> - **Catalogue purgé** : 14/14 produits de test en corbeille (0 visible),
>   sitemap = **8 URLs statiques, 0 URL de test** (était 18) ; `/`, `/products`,
>   `/sitemap.xml` → 200. L'import du vrai catalogue reste à faire.
> - **Checkout local réparé** : `.next` corrompu par un build concurrent →
>   5 endpoints en **200/400** (plus de 404 HTML).
> - **Restent :** parcours navigateur complet (bloqué : skill `browser`
>   retiré), console 0 erreur, mesures perf CLS/LCP/INP, import catalogue,
>   étapes 7/8 humaines.

## 10. Retour arrière

Critères et procédure détaillés dans `MONITORING_AND_ROLLBACK.md`. Résumé : bascule Vercel vers le déploiement précédent en un clic (Deployments → Promote) ; les migrations additives étant sans suppression, aucun rollback de schéma n'est requis pour un retour applicatif (les nouvelles tables/colonnes nullables restent inertes).
