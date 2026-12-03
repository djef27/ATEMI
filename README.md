# E-commerce boutique Bénin

Plateforme e-commerce multi-vendeurs pour le Bénin. Next.js 15 + Supabase + TypeScript + Tailwind CSS.

## Installation

```bash
npm install
```

## Variables d'environnement

Copier `.env.example` en `.env.local` et renseigner les valeurs :

```bash
cp .env.example .env.local
```

### Variables requises

| Variable | Description | Côté |
|----------|-------------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clé publique Supabase | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé service role Supabase (admin) | Serveur |

### Variables optionnelles

| Variable | Description | Côté |
|----------|-------------|------|
| `NEXT_PUBLIC_APP_URL` | URL publique de l'app (ex: https://atemi.bj), requis pour les webhooks | Public |
| `NEXT_PUBLIC_APP_NAME` | Nom de l'app | Public |
| `NEXT_PUBLIC_ADMIN_WHATSAPP` | Numéro WhatsApp admin | Public |
| `WHATSAPP_API_TOKEN` | Token API WhatsApp | Serveur |
| `WHATSAPP_PROVIDER` | Provider WhatsApp (défaut: mock) | Serveur |
| `WHATSAPP_API_URL` | URL API WhatsApp (ex: graph.facebook.com) | Serveur |
| `WHATSAPP_APP_SECRET` | App secret Meta (validation webhook) | Serveur |
| `WHATSAPP_VERIFY_TOKEN` | Token de vérification webhook WhatsApp | Serveur |
| `PAYMENT_PROVIDER` | `mock` en développement, sinon `kkiapay` ou `fedapay` | Serveur |
| `PAYMENT_API_KEY` | Clé API paiement | Serveur |
| `PAYMENT_API_SECRET` | Secret API paiement | Serveur |
| `PAYMENT_WEBHOOK_SECRET` | Secret webhook paiement | Serveur |
| `KKIAPAY_PUBLIC_KEY` | Clé publique KKiaPay transmise au widget web (non secrète) | Serveur |
| `KKIAPAY_PRIVATE_KEY` | Clé privée KKiaPay (vérification serveur) | Serveur |
| `KKIAPAY_SECRET_KEY` | Clé secrète KKiaPay (vérification serveur) | Serveur |
| `KKIAPAY_SANDBOX` | `true` avec les clés Sandbox, `false` avec les clés Live | Serveur |
| `UPSTASH_REDIS_REST_URL` | URL Upstash Redis (rate limiting production) | Serveur |
| `UPSTASH_REDIS_REST_TOKEN` | Token Upstash Redis | Serveur |
| `BREVO_API_KEY` | Clé API Brevo (emails transactionnels) | Serveur |
| `CRON_SECRET` | Secret Bearer pour les routes cron (`/api/notifications/dispatch`, `/api/cron/*`) | Serveur |
| `OPENAI_API_KEY` | Clé OpenAI (Content Engine : textes + images) | Serveur |
| `ELEVENLABS_API_KEY` | Clé ElevenLabs (voix) | Serveur |
| `TIKTOK_CLIENT_KEY` / `TIKTOK_CLIENT_SECRET` | Clés API TikTok (publication vidéo) | Serveur |
| `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` | Clés API Facebook/Instagram (publication) | Serveur |
| `CONTENT_ENGINE_STORAGE_BUCKET` | Bucket de stockage Content Engine | Serveur |

## Lancement développement

```bash
npm run dev
```

http://localhost:3000

Un seul serveur de développement doit utiliser le port 3000 : le script `dev` refuse d'en démarrer un second (deux instances `next dev` se partagent `.next` et corrompent le cache webpack). Si le cache a déjà été corrompu (erreur `Cannot find module './vendor-chunks/...'`), repartir avec :

```bash
npm run dev:clean
```

`npm run dev:turbo` démarre le serveur avec Turbopack, nettement plus rapide sur les grosses compilations.

Les images de produits proviennent de Supabase Storage et sont servies via `src/lib/image-loader.ts`. Les ressources locales (icônes, motifs et espaces réservés) restent dans `public/`; aucune image Unsplash ou Pexels n'est requise.

## Tests

```bash
npm test
```

## Build production

```bash
npm run build
```

## Lancement production

```bash
npm run start
```

## Configuration Supabase

1. Créer un projet Supabase
2. Exécuter les migrations SQL dans `supabase/migrations/`
3. Configurer les variables d'environnement
4. Le service role key est nécessaire pour les opérations admin (confirmation de paiement)

## Configuration WhatsApp

Renseigner `WHATSAPP_API_TOKEN` et `WHATSAPP_PROVIDER` dans `.env.local` pour activer les notifications WhatsApp. Sans ces variables, l'app fonctionne en mode mock.

## Configuration paiement

Pour KKiaPay, renseigner `PAYMENT_PROVIDER=kkiapay` et les trois clés `KKIAPAY_*`. Configurer `KKIAPAY_SANDBOX=true` avec les clés Sandbox ou `false` avec les clés Live ; dans un déploiement Vercel Preview, le mode Sandbox est utilisé par défaut si cette variable est absente. Le widget est chargé après création de la commande, puis chaque transaction est vérifiée côté serveur avec le SDK officiel avant confirmation. Pour FedaPay, renseigner `PAYMENT_PROVIDER=fedapay`, `PAYMENT_API_SECRET` et `PAYMENT_WEBHOOK_SECRET` ; les webhooks signés sont vérifiés avant confirmation. Seuls KKiaPay et FedaPay sont proposés en production. Les moyens disponibles par pays sont exposés par `GET /api/payment/methods`.

## Architecture

- **Frontend** : Next.js 15 (App Router), React 18, Tailwind CSS
- **Backend** : Supabase (PostgreSQL, Auth, RLS (Row Level Security))
- **State** : Zustand (panier persisté en localStorage)
- **Types** : TypeScript strict

## Routes

| Route | Description | Auth |
|-------|-------------|------|
| `/` | Accueil | Public |
| `/products` | Catalogue | Public |
| `/products/[slug]` | Détail produit | Public |
| `/a-propos`, `/comment-ca-marche`, `/devenir-vendeur`, `/contact` | Informations et contact | Public |
| `/cgv`, `/politique-de-confidentialite` | Documents légaux | Public |
| `/cart` | Panier | Public |
| `/checkout`, `/paiement`, `/confirmation`, `/recu`, `/suivi` | Passage de commande, paiement et suivi | Le checkout ne requiert pas de compte; les données de commande sont contrôlées par les mécanismes du parcours |
| `/mes-commandes`, `/mes-commandes/[id]`, `/mon-compte` | Commandes et compte client | Client connecté |
| `/login` | Connexion | Public |
| `/register` | Inscription | Public |
| `/forgot-password`, `/reset-password` | Récupération du compte | Public avec jeton de réinitialisation |
| `/admin` | Dashboard admin | Admin |
| `/admin/commandes`, `/admin/paiements`, `/admin/vendeurs`, `/admin/produits`, `/admin/categories`, `/admin/livraison` | Gestion et opérations | Admin |
| `/admin/content/*` | Outils de contenu | Admin |
| `/vendor` | Dashboard vendeur | Vendeur |
| `/vendor/commandes`, `/vendor/produits` | Gestion vendeur | Vendeur actif |
| `/design-system`, `/mobile-preview` | Outils de démonstration | Voir les restrictions d'environnement propres à chaque page |

La cartographie détaillée des 39 pages et 44 API, ainsi que les limites de vérification des accès, figure dans [`docs/audit/ADDENDUM-2026-12-03.md`](./docs/audit/ADDENDUM-2026-12-03.md).
