# GO_LIVE_RUNBOOK — Mise en production Atémi (documents uniquement, rien n'est exécuté par l'agent)

> **Statut :** procédure à exécuter par l'opérateur (toi), dans l'ordre, uniquement après ton autorisation explicite à chaque étape marquée 🔒.
> **2026-12-16 :** les étapes **2** et **3** ont été exécutées avec l'autorisation
> explicite du propriétaire — preuves dans
> `docs/audit/AUDIT_REMOTE_VERIFICATION_20261216.md` (§5 et §9). Toutes les autres
> étapes 🔒 restent non exécutées.

## Vue d'ensemble

| # | Étape | Autorisation |
|---|---|---|
| 1 | Sauvegarde Supabase production vérifiée (+ test de restauration) | 🔒 |
| 2 | Revue RLS (policies des tables existantes + nouvelles) | ✅ exécutée (2026-12-16) |
| 3 | Dry-run migrations additives sur projet sandbox cloné | ✅ exécutée (2026-12-16) |
| 4 | Application des migrations additives en production | 🔒 |
| 5 | Variables d'environnement Production Vercel (`ENV_CHECKLIST.md`) | 🔒 |
| 6 | Déploiement Production Vercel depuis `redesign/beauty-store` (ou branche promue) | 🔒 |
| 7 | DNS du domaine vers Vercel | 🔒 |
| 8 | Activation paiement (sandbox puis live, `PAYMENT_ACTIVATION_CHECKLIST.md`) | 🔒 |
| 9 | Vérifications post-déploiement (parcours clés, erreurs, paiements de test sandbox) | — |
| 10 | Rollback si critères déclenchés (`MONITORING_AND_ROLLBACK.md`) | 🔒 |

## 1. Sauvegarde Supabase 🔒

1. Console Supabase → projet production → Database → Backups : vérifier la présence d'un backup récent (horodatage ≤ 24 h) et lancer un backup manuel daté.
2. Restaurer ce backup sur un projet jetable (ou réplique) et vérifier : nombre de lignes `products`/`orders`/`payments`, connexion avec la clé anon du projet restauré sur une page de test.
3. **Critère de passage :** restauration testée avec succès et notée (date, projet jetable, résultat des comptages). Sans restauration testée, ne pas continuer.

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
> corrigé dans `20261216120000` (§9.4). Étape 4 **non autorisée** : rien n'a été poussé en
> production.

## 4. Application en production 🔒

```bash
supabase link --project-ref <PROD_REF>   # après autorisation explicite uniquement
supabase migration list                  # contrôle d'ordre avant push
supabase db push                         # 20261206100000 puis 20261212120000
```

Vérifications post-application : mêmes requêtes que le dry-run (§3), plus smoke test de l'application Preview pointant sur la production (lecture catalogue, fiche avec overlay cosmétique vide = dégradation propre).

## 5. Variables d'environnement Production 🔒

Suivre `ENV_CHECKLIST.md` : toutes les variables requises définies pour l'environnement **Production** Vercel (et pas seulement Preview), valeurs jamais affichées dans les logs/tickets.

## 6. Déploiement Production 🔒

1. Promouvoir la branche `redesign/beauty-store` (ou merger vers la branche de production du projet) — jamais de force-push.
2. Vercel → Deployments → vérifier le build vert, puis `Promote to Production` (ou attendre le déploiement automatique de la branche de production).
3. Noter l'URL de déploiement production et l'artefact/commit déployé.

## 7. DNS 🔒

1. Chez le registrar : enregistrer les DNS du domaine vers Vercel (CNAME/ALIAS selon le type apex/sous-domaine choisi dans le dashboard Vercel → Domains).
2. Attendre la propagation et l'émission du certificat (dashboard Vercel → domaine « Valid »).
3. Vérifier `https://<domaine>/` sert l'application (pas de page registrar/constructeur).

## 8. Activation paiement 🔒

Suivre `PAYMENT_ACTIVATION_CHECKLIST.md` : d'abord le sandbox complet (commande de test 200 XOF minimum, retours navigateur, webhooks signés, réconciliation), puis seulement le live avec les garde-fous décrits. Ne jamais activer le live sur la Preview.

## 9. Vérifications post-déploiement

- Parcours clés sur le domaine réel : accueil, catalogue filtré, fiche, tiroir panier, checkout (mode sandbox ou mock selon l'étape d'activation), confirmation, suivi de commande.
- Console navigateur : 0 erreur d'hydratation, 0 erreur JS bloquante.
- Vercel → Logs : absence d'erreurs 5xx en régime normal sur 30 min.
- Supabase → Logs : absence d'erreurs RLS en masse sur le rôle anon.
- Mesures : rejouer la recette moble throttlé (CLS ≤ 0,1 attendu, LCP documenté Phase 4/5).

## 10. Retour arrière

Critères et procédure détaillés dans `MONITORING_AND_ROLLBACK.md`. Résumé : bascule Vercel vers le déploiement précédent en un clic (Deployments → Promote) ; les migrations additives étant sans suppression, aucun rollback de schéma n'est requis pour un retour applicatif (les nouvelles tables/colonnes nullables restent inertes).
