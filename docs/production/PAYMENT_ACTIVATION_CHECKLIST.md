# PAYMENT_ACTIVATION_CHECKLIST — SasPay sandbox puis live 🔒

> Aucun paiement réel n'a été effectué pendant les Phases 1-5. Cette checklist est à exécuter par l'opérateur, dans l'ordre. Le live ne s'active qu'après le sandbox complet validé.

## Fournisseurs présents dans le code

| Fournisseur | État code | Pays réellement supportés par l'implémentation |
|---|---|---|
| Mock | Dev uniquement — interdit en production par la config | — |
| SasPay | Initiation branchée (session durable `saspay_checkout_sessions`), vérification distante, webhook HMAC-SHA256, réconciliation + idempotence — tests mocks verts (34/34, Phase 3 §3.6 rejouée Phase 5) | **BJ uniquement** à l'initiation (`createCheckoutSession` rejette tout autre pays) ; l'exposition checkout doit rester limitée au BJ tant que le support multi-pays n'est pas branché |
| KKiaPay | Initiation widget + vérification historique indépendante (fonctionne même si SasPay est actif) | Selon config marchand |
| FedaPay | Initiation + webhook HMAC | Selon config marchand |

## Phase A — Compte marchand sandbox 🔒

1. Créer le compte marchand SasPay **sandbox**, récupérer : clé API sandbox (`sk_test_…`), secret webhook sandbox.
2. Enregistrer chez SasPay les URLs de retour et de webhook pointant sur la **Preview** (jamais la production à ce stade) :
   - Retour navigateur : la page `/paiement` du domaine Preview.
   - Webhook : `https://<preview>/api/payment/saspay/webhook`.
3. Variables Preview uniquement : `SASPAY_MODE=sandbox`, `SASPAY_API_KEY_SANDBOX`, `SASPAY_WEBHOOK_SECRET`, `PAYMENT_PROVIDER=saspay`, `SASPAY_LIVE_ENABLED` absent ou `false`.

## Phase B — Scénarios sandbox à rejouer (tous doivent passer) 🔒

Commande de test ≥ 200 XOF (minimum constaté côté SasPay sandbox).

| Scénario | Attendu | Preuve à conserver |
|---|---|---|
| Initiation | Session persistée, `payment_url` retournée, montant issu de la session (pas du client) | Capture + ligne de log |
| Succès (retour + webhook) | Commande confirmée une seule fois (RPC), statut payé, e-mail de confirmation si Brevo sandbox branché | Statut commande + `payments` |
| Échec transaction | Commande marquée échouée, pas de confirmation RPC | Statut paiement |
| Annulation | Session `cancelled`, commande échouée proprement | Statut session |
| Expiration | Session `expired`, commande échouée proprement | Statut session |
| Montant divergent | Rejet sans appel RPC (la vérification distante fait foi) | Log de réconciliation |
| Rejeu webhook | Réponse stockée renvoyée, aucune double confirmation | Compteur RPC = 1 |
| Signature invalide | HTTP 401 avant toute réconciliation | Log + statut HTTP |
| Double retour navigateur | Aucune activation sur simple retour frontend (attendre la vérification serveur) | Statut inchangé avant webhook |

Critère de passage : **les 9 scénarios** verts en sandbox, avec captures/logs datés. Tout échec = retour au code et rejeu complet.

## Phase C — Live 🔒 (autorisation séparée)

1. Compte marchand **live** SasPay ; clés live (`sk_live_…`), secret webhook live distincts.
2. URLs de retour/webhook sur le **domaine de production** uniquement.
3. Variables Production : `SASPAY_MODE=live`, `SASPAY_API_KEY_LIVE`, `SASPAY_WEBHOOK_SECRET` (live), `SASPAY_LIVE_ENABLED=true` — les gardes du code refusent le live sans l'ensemble (préfixe de clé, environnement Vercel Production).
4. Premier paiement live réel de faible montant, vérification complète (ordre, webhook, reçu), puis seulement ouverture générale.
5. **Garde-fou anti-live-accidentel :** ne jamais poser les clés live sur la Preview ; ne jamais mettre `SASPAY_LIVE_ENABLED=true` hors Production ; le sandbox reste interdit en Production par la config.

## KKiaPay / FedaPay (si activés ensuite)

Même séquence : compte sandbox → scénarios rejoués → clés live en Production uniquement. La vérification historique KKiaPay reste fonctionnelle même si SasPay devient le fournisseur actif.
