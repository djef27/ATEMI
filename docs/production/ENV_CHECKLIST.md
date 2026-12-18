# ENV_CHECKLIST — Variables d'environnement (noms et rôles uniquement, jamais les valeurs)

> L'agent n'a lu ni ne lira aucune valeur. Cette checklist sert à l'opérateur pour compléter Vercel (Preview ≠ Production : chaque variable doit exister dans le bon environnement).

## Variables requises en Production

| Variable | Rôle | Preview | Production |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase (publique, préfixée au build) | ✅ à vérifier | 🔒 requise |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clé anon (publique, lecture RLS) | ✅ à vérifier | 🔒 requise |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé service_role (serveur uniquement, contourne la RLS) — **secret** | ✅ à vérifier | 🔒 requise, rotation à ta charge (voir ci-dessous) |
| `NEXT_PUBLIC_APP_URL` | URL publique de l'application (SEO, e-mails, redirections) | Preview auto | 🔒 = domaine réel |
| `NEXT_PUBLIC_CONTACT_*` (adresse, téléphone, e-mail, ville, pays) | Coordonnées affichées | optionnel | à définir |
| `NEXT_PUBLIC_FACEBOOK_URL`, `NEXT_PUBLIC_INSTAGRAM_URL` | Liens sociaux du footer | optionnel | à définir si utilisés |
| `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` | Expéditeur Brevo | sandbox | 🔒 adresse vérifiée |
| `BREVO_API_KEY` | Envoi d'e-mails transactionnels — **secret** | sandbox | 🔒 requise pour tout e-mail réel |
| `CRON_SECRET` | Protège les routes cron (`/api/cron/*`) — **secret** | à vérifier | 🔒 requise |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limiting distribué — **secret** pour le token | à vérifier | 🔒 requise si le rate limiting doit être distribué |
| `PAYMENT_PROVIDER` | Fournisseur actif (`saspay` par défaut du code) | sandbox | 🔒 voir `PAYMENT_ACTIVATION_CHECKLIST.md` |
| `SASPAY_MODE`, `SASPAY_API_KEY_SANDBOX`, `SASPAY_API_KEY_LIVE`, `SASPAY_WEBHOOK_SECRET`, `SASPAY_LIVE_ENABLED` | Paiement SasPay — **secrets** | sandbox uniquement | 🔒 live seulement après checklist paiement |
| `KKIAPAY_PUBLIC_KEY`, `KKIAPAY_PRIVATE_KEY`, `KKIAPAY_SECRET_KEY`, `KKIAPAY_SANDBOX`, `KKIAPAY_ALLOW_SANDBOX_PRODUCTION` | Paiement KKiaPay — **secrets** | sandbox uniquement | 🔒 seulement si KKiaPay est activé |
| `PAYMENT_API_KEY`, `PAYMENT_API_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `PAYMENT_FEDAPAY_LIVE_ENABLED` | Paiement FedaPay — **secrets** | sandbox uniquement | 🔒 seulement si FedaPay est activé |
| `WHATSAPP_*` (token, phone number id, verify token, app secret) | Webhook WhatsApp entrant — **secret** | à vérifier | 🔒 seulement si WhatsApp activé |
| `FACEBOOK_APP_ID`, `TIKTOK_CLIENT_KEY` | Intégrations sociales | optionnel | optionnel |
| `CONTENT_ENGINE_ENABLED` | Moteur de contenu IA | désactivé par défaut | à arbitrer |
| `NEXT_PUBLIC_ATEMI_SUPABASE_ENV`, `NEXT_PUBLIC_SUPABASE_SANDBOX_URL`, `NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY`, `SUPABASE_SANDBOX_SERVICE_ROLE_KEY` | Bascule sandbox locale/dev — **ne doivent pas pointer la production en Preview** | dev uniquement | ⛔ à laisser vides/absentes en Production |

Variables pilotées par Vercel automatiquement (ne pas définir) : `VERCEL`, `VERCEL_ENV`, `VERCEL_URL`, `URL`, `DEPLOY_PRIME_URL`.

## Distinction Preview / Production

- La Preview utilise les variables de l'environnement Preview (projet Supabase de test ou sandbox ; clés paiement sandbox ; `PAYMENT_PROVIDER` jamais en live).
- La Production exige son jeu complet : URL Supabase prod, clés prod, `NEXT_PUBLIC_APP_URL` = domaine réel, secrets de paiement live uniquement à l'étape d'activation.
- Toute variable `NEXT_PUBLIC_*` est figée au build : changer la Production exige un redéploiement.

## Rotation de `SUPABASE_SERVICE_ROLE_KEY` (à ta charge) 🔒

1. Supabase → Settings → API → générer une nouvelle clé service_role.
2. Mettre à jour la variable dans Vercel (Production **et** Preview si partagée) puis redéployer.
3. Vérifier les logs (aucune erreur d'auth service_role), révoquer l'ancienne clé dans Supabase.
4. Ne jamais coller la clé dans un ticket, un log ou un document.

## Garde-fous constatés dans le code (Phase 5)

- `SASPAY_LIVE_ENABLED` doit valoir `true` (et la clé live préfixée `sk_live_`) pour tout paiement live ; le sandbox est interdit sur Vercel Production.
- Le mode mock est interdit en production par la configuration paiement.
- Aucun secret n'est lu par l'agent pendant les phases : les valeurs ne sont jamais imprimées ni commitées (scan du dépôt en §4.6 du rapport).
