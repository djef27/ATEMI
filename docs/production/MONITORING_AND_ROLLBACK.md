# MONITORING_AND_ROLLBACK — Suivi post-mise en ligne et retour arrière 🔒

## Outils présents dans le projet / la plateforme

| Signal | Source existante | Accès |
|---|---|---|
| Erreurs runtime et logs de fonctions | Vercel → projet → Logs / Observability | 🔒 compte propriétaire |
| Erreurs base / requêtes lentes | Supabase → Logs (Postgres, Auth, API) | 🔒 compte propriétaire |
| Erreurs build/déploiements | Vercel → Deployments (chaque build conserve ses logs) | 🔒 |
| Événements paiement | Table `payments` + `order_status_history` (statuts, webhooks reçus, motifs d'échec) | via back-office admin |
| Performance lab | Rejeux Playwright/CDP des Phases 4-5 (scripts en dossier temp de session — à réinstaller côté opérateur si besoin) | reproductible |

Aucun outil de suivi (Sentry, analytics) n'est intégré au code à ce jour. Proposition minimale avant l'ouverture : brancher un collecteur d'erreurs front (ex. Sentry ou équivalent) sur l'identifiant du projet, avec alertes sur les erreurs JS et les échecs d'hydratation.

## Seuils d'alerte proposés (à valider par l'opérateur)

| Signal | Seuil | Action immédiate |
|---|---|---|
| Erreurs 5xx Vercel | > 1 % des requêtes sur 10 min | Consulter les logs, préparer le rollback si la cause n'est pas identifiée sous 30 min |
| Échecs webhook paiement | Tout webhook en échec répété (≥ 3/h) | Vérifier les signatures/URLs chez le fournisseur avant tout nouvel encaissement |
| Erreurs JS front (console) | Nouvelle erreur récurrente (> 0,5 % des sessions) | Reproduction sur Preview, correction, redéploiement |
| CLS/LCP (mesures hebdomadaires rejouées) | CLS médian > 0,1 ou LCP catalogue en hausse > 20 % | Audit performance (protocole Phase 4/5) |
| Erreurs RLS Supabase | Pic d'erreurs `permission denied` en anon/authenticated | Revue des policies avant tout changement |
| Checkout sans confirmation | Commandes payées non confirmées > 0 sur 1 h | Vérifier la réconciliation avant d'encaisser davantage |

## Tableau de bord minimal (hebdomadaire, 15 minutes)

1. Vercel : taux d'erreur, durée des fonctions, déploiements.
2. Supabase : logs d'erreurs, croissance des tables `orders`/`payments`, backups présents.
3. Back-office admin : commandes en échec de paiement, sessions SasPay expirées/annulées, stocks à zéro anormaux.
4. Mesure synthétique : accueil + catalogue + fiche en mobile throttlé (CLS/LCP) — comparer aux références Phase 5 (CLS 0,008 ; LCP 3,1–4,5 s en lab).

## Procédure de rollback Vercel 🔒

1. **Déclencheurs :** erreur 5xx soutenue inexpliquée, parcours d'achat cassé en production, régression paiement confirmée, ou décision opérateur.
2. Vercel → projet → Deployments → déploiement précédent `READY` → **Promote to Production** (bascule immédiate, sans rebuild).
3. Vérifier le domaine réel (accueil + catalogue + fiche + checkout) sur le déploiement restauré.
4. Les migrations additives étant sans suppression (colonnes nullables, nouvelles tables), **aucun rollback de schéma** n'est nécessaire pour un retour applicatif : le code restauré ignore les objets ajoutés. Un rollback de migration ne se ferait que sur décision séparée (jamais de suppression en urgence).
5. Consigner : heure, déploiement restauré, cause, et correctif avant tout nouveau déploiement.

## Après incident

- Rejouer la recette complète (skill `atemi-ecommerce-recette`) sur Preview avant tout redéploiement.
- Ajouter un test automatisé pour la cause racine si reproductible en Jest/Playwright.
- Mettre à jour `docs/skills/LESSONS_LEARNED.md`.
