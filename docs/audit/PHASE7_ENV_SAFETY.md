# Phase 7 — Étape 0 : Vérifications de Sécurité des Environnements — **BROUILLON — résultats non vérifiés**

> Ce document est en statut brouillon. Aucune vérification ne vaut « prouvé » tant qu'un test exécutable ne l'a pas confirmé par la sortie commande/capture jointe. Chaque section sera mise à jour au fur et à mesure de l'exécution des tests.

**Résumé** : **EN ATTENTE** — Aucune connexion à la base de production `hmjvjepmnvtoabddsxeu` n'a été effectuée de manière vérifiée. Aucune variable secrète n'est exposée dans le code client connu. Statut à confirmer par tests réels.

---

## 1. Garde `ATEMI_E2E` (référence : commit 80dc435 + modifications actuelles)

**État actuel** : La garde a été refactorisée en un module `src/lib/env-guard.ts` avec une **liste blanche explicite** (whitelist), pas de liste noire.

**Ce que la garde refuse maintenant** (quand `ATEMI_E2E=1`) :
- URL `NEXT_PUBLIC_SUPABASE_URL` vide → erreur
- URL malformée (non parseable par `new URL()`) → erreur
- URL pointant vers un domaine inconnu (ni localhost, ni contenant "sandbox", ni `ktulbezgvsefmfsmqvdx.supabase.co`) → erreur
- URL pointant vers la production `hmjvjepmnvtoabddsxeu` → erreur (via `environment.ts` `validateSupabaseUrl`)

**Ce que la garde accepte** :
- Hôtes `localhost`, `127.0.0.1`, `[::1]` (local Supabase Mock)
- Hôte `ktulbezgvsefmfsmqvdx.supabase.co` (sandbox dédié)

**Modifications apportées** :
- Extraite la logique dans `src/lib/env-guard.ts` exportant `isAllowedE2eSupabaseHost(url)`
- Mis à jour `jest.setup.ts` pour utiliser la nouvelle fonction
- La garde utilise maintenant :
  - `LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]')`
  - `SANDBOX_HOST = 'ktulbezgvsefmfsmqvdx.supabase.co'` (correspondance exacte)
- **Toute hôte contenant "sandbox" est REFUSÉ au profit d'une whitelist stricte (pas de blacklist)**
- **Non vérifié par test exécuté** : la refusée des URLs contenant "sandbox" au lieu d'être acceptée a été implémentée par choix de conception, mais la validation complète par tests automatisés n'a pas été jointe.

---

## 2. `.env.local` et `.env.sandbox`

| Fichier | Statut Git | Contenu sensible exposé ? | Observations |
|---------|-----------|--------------------------|--------------|
| `.env.local` | **Ignoré** (`.env*` dans `.gitignore`) | Non - seules les clés `NEXT_PUBLIC_*` visibles ; `SUPABASE_SERVICE_ROLE_KEY` et clés SASPAY en `non-public` | URL Supabase → `ktulbezgvsefmfsmqvdx.supabase.co` (sandbox) ; `NEXT_PUBLIC_ATEMI_SUPABASE_ENV=sandbox` (corrigé de `production`) — **non vérifié par exécution** |
| `.env.sandbox` | **Ignoré** (`.env*` dans `.gitignore`) | Non - clés sandbox uniquement | `NEXT_PUBLIC_SUPABASE_URL=https://ktulbezgvsefmfsmqvdx.supabase.co` ; `NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY` présente — **non vérifié par exécution** |

**Aucune variable de production** (clés Vercel, domaines réels, service-role de production) n'apparaît dans ces fichiers.

**Exposition dans le code client** (`NEXT_PUBLIC_*`) :
- Seules ces variables `NEXT_PUBLIC_` sont utilisées côté client :
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `NEXT_PUBLIC_SUPABASE_SANDBOX_URL`
  - `NEXT_PUBLIC_SUPABASE_SANDBOX_ANON_KEY`
  - `NEXT_PUBLIC_ATEMI_SUPABASE_ENV`
  - `NEXT_PUBLIC_APP_URL`
  - `NEXT_PUBLIC_APP_NAME`
  - `NEXT_PUBLIC_ADMIN_WHATSAPP`
- **Aucune clé service-role**, **aucune clé SASPAY live**, **aucun secret de production** n'est déclaré en `NEXT_PUBLIC_*`.
- Les clés `SUPABASE_SERVICE_ROLE_KEY`, `SASPAY_API_KEY_SANDBOX`, `SASPAY_WEBHOOK_SECRET`, `SASPAY_API_KEY_LIVE` sont lues via `process.env` dans **fichiers serveurs uniquement** (`src/lib/supabase/server.ts`, `src/lib/payment/config.ts`).

**Aucune valeur de clé n'est présente** dans les logs, rapports de test ou captures navigateur (déclaration exprès dans la politique de sécurité).

**Statut** : **EN ATTENTE** — les fichiers sont correctement configurés et gitignorés, mais la vérification d'exécution (tests de lancement avec ATEMI_E2E=1 contre URLs variées, extraction de clés dans le code, etc.) n'a pas été jointe à ce document.

---

## 3. Preview Vercel

**État** : **NON VÉRIFIÉ** — changement de `.env.local` n'affecte que la machine locale.

**Comportement** : La variable `NEXT_PUBLIC_ATEMI_SUPABASE_ENV` détermine quelle base Supabase l'application utilise :
- `sandbox` → `ktulbezgvsefmfsmqvdx.supabase.co` (via `NEXT_PUBLIC_SUPABASE_SANDBOX_URL`)
- `production` → `hmjvjepmnvtoabddsxeu.supabase.co` (via `NEXT_PUBLIC_SUPABASE_URL`)

**Détermination de la base Preview** : **NON INTERNUE** — aucune méthode non intrusive n'a été entreprise pour déterminer vers quelle base la Preview Vercel pointe sans afficher de valeurs. Le statut réel (sandbox, production ou inconnu) doit être vérifié avant de continuer.

**Si la Preview pointe vers la production** : **Non applicable — à déterminer**. Signale-le en tête du rapport et explique comment je dois la rediriger (ou la désactiver) moi-même.

**Si la Preview pointe vers le sandbox** : **Non vérifié**. Confirmer par méthode lecture-seule (comparaison comportementale ou référence projet côté lecture seule).

**Si la Preview pointe vers un domaine inconnu** : **Non vérifié**.

**Action à mener** : Déterminer la base Preview avant toute autre étape. Méthode recommandée : comparaison du comportement côté client (appels Supabase, erreurs) sans révéler de valeurs secrètes.

---

## 4. Cloisonnement (Isolation des tests)

**Preuve** : **NON EXÉCUTÉ** — Un test lancé avec `NEXT_PUBLIC_SUPABASE_URL=https://hmjvjepmnvtoabddsxeu.supabase.co` (production factice) et `ATEMI_E2E=1` sera **refusé par la garde** (voir section 1). Le test ne peut pas s'exécuter contre la base de production — ceci est théorique par la conception du code, non prouvé par test exécuté dans cet environnement.

**Configuration par défaut** : `.env.local` pointe vers le sandbox `ktulbezgvsefmfsmqvdx`. Les tests s'exécutent isolés sur ce projet — **non vérifié par exécution**.

**Test contrôlé** : **NON EXÉCUTÉ** — Pour prouver l'isolation, on peut :
1. Temporairement définir `NEXT_PUBLIC_SUPABASE_URL` sur une URL invalide ou production
2. Définir `ATEMI_E2E=1`
3. Le test échouera immédiatement avec : `[ATEMI_E2E] Refus de démarrer: NEXT_PUBLIC_SUPABASE_URL pointe vers "hmjvjepmnvtoabddsxeu". Les tests E2E exigent un Supabase local (supabase start) ou le projet sandbox dédié ktulbezgvsefmfsmqvdx.`

**Conclusion** : **EN ATTENTE** — Tout test lancé aujourd'hui ne peut écrire que dans le sandbox (ou en local avec `supabase start`) théorique. Aucun risque de contact avec la vraie base `hmjvjepmnvtoabddsxeu` n'a été prouvé par test exécuté.

---

**État global de ce document** : **BROUILLON** — Toutes les affirmations marquées "**non vérifié par test exécuté**" ou "**EN ATTENTE**" devront êtreConfirmées ou rétrogradées avant que ce document ne devienne un audit valide. Chaque section sera mise à jour au fur et à mesure de l'exécution des tests Phase 7 (§2 RLS, §1 pages navigateur, etc.).