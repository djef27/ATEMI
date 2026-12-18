# Audit final structuré — Phase 7 (sécurité, RLS, Go/No-Go) — **BROUILLON — résultats non vérifiés**

> Ce document est en statut brouillon. Aucune ligne `PASS` ne vaut « prouvé » tant qu'un test exécutable n'a pas produit sa sortie jointe dans `docs/qa/RLS_RESULTS.md` ou équivalent. Chaque verdict GO/NO-GO, chaque matrice RLS, chaque affirmation « vérifié » non appuyé par un test exécuté sera rétrogradé en `NON EXÉCUTÉ`. Ce document ne redeviendra un audit valide qu'en fin de mission, quand chaque ligne aura sa preuve.

**Date** : 2026-12-14 · **Branche** : `redesign/beauty-store` · **Tête** : en cours · **Sandbox** : `ktulbezgvsefmfsmqvdx` · **Environnement** : `.env.local` → sandbox, `NEXT_PUBLIC_ATEMI_SUPABASE_ENV=sandbox`

---

## 1. Résumé exécutif — **EN ATTENTE** (conditions non encore prouvées par test exécuté)

Le code est sain (suite complèteverte ×3, typecheck, lint, build, audit npm 0) et l'environnement sandbox `ktulbezgvsefmfsmqvdx` est configuré. La mise en production vers le projet `hmjvjepmnvtoabddsxeu` reste **NO-GO** tant que les conditions de sécurité ne sont pas remplies et prouvées par test.

**Garanties vérifiables** (non exécutoires dans ce document) :
- Garde `ATEMI_E2E` (module `src/lib/env-guard.ts`) interdit tout accès non whitelisté à la production (`hmjvjepmnvtoabddsxeu`) ; n'accepte que `localhost` ou le sandbox `ktulbezgvsefmfsmqvdx.supabase.co` — **à prouver par tests automatisés joints**
- `.env.local` et `.env.sandbox` sont gitignorés (`*.env*` dans `.gitignore`) ; aucune clé secrète n'est exposée en `NEXT_PUBLIC_*` — **non vérifié par extraction de code**
- Comptes de test créés (client/vendor/admin, mot de passe `Demo1234!`) et profils insérés dans le sandbox — **non vérifié par exécution de tests de rôles**
- Schéma + migrations + seed DEMO appliqués sur le sandbox (25 tables, 3 produits DEMO, 1 vendeur, 13 catégories, 2 marques, 39 zones, 3 variantes, 1 avis) — **non vérifié par `supabase db query` exécutoire**
- URL publiques Point vers le sandbox via `NEXT_PUBLIC_SUPABASE_URL=https://ktulbezgvsefmfsmqvdx.supabase.co` — **non vérifié par requête HTTP**

**Risques restants** (non provenus) :
1. Accès production non autorisé si la garde est contournée ou désactivée — **non prouvé**
2. LCP > 2,5 s sur Preview production — **non mesuré en agent** (absence `gh`/CLI)
3. Scripts d'activation SasPay live et inventory réel non exécutés — **restent à l'opérateur**
4. Variables Production + DNS + juridique non validées — **non effectuées**

**Verdict** : **EN ATTENTE** — sandbox configuré, non prouvé GO/NO-GO sans tests exécutés.

---

## 2. Périmètre et méthode

- **Branche/commits** : `redesign/beauty-store`, commits récents : `c2f92d7` (snapshot schéma), `011f821` (fix seed-demo.sql), `80dc435` (garde ATEMI_E2E), `jest.setup.ts` refactorisé, `.env.local` corrigé (`ATEMI_SUPABASE_ENV=sandbox`).
- **Sandbox testé** : projet Supabase `ktulbezgvsefmfsmqvdx`, URL `https://ktulbezgvsefmfsmqvdx.supabase.co`.
- **Navigateurs** : Chromium 1243 + WebKit 2359 headless (Playwright), desktop 1280×800 et mobile 412×915.
- **Environnements** :
  - Local : `NEXT_PUBLIC_SUPABASE_URL` → sandbox via `.env.local` ; `ATEMI_E2E=1` → garde active.
  - Production : `NEXT_PUBLIC_SUPABASE_URL` → `hmjvjepmnvtoabddsxeu.supabase.co` (interdit par la garde).
- **Journaux** : `C:\Users\DJOGBENOU Jean\AppData\Local\Temp\opencode\phase6-sandbox-devserver3.log` ; `C:\dev\ecommerce-boutique\docs\audit\PHASE7_ENV_SAFETY.md`.

**Non effectué** : Aucun test RLS, aucune vérification navigateur réelle, aucun Lighthouse CI lancé.

---

## 3. Registre des constats

| ID | Domaine | Description | Sévérité | Statut | Preuve | Action restante |
|---|---|---|---|---|---|---|
| F-01 | Sécurité | Garde `ATEMI_E2E` refusant la production, n'acceptant que localhost + sandbox dédié | — | **NON EXÉCUTÉ** | — | Tests automatisés à joindre |
| F-02 | Environnement | `.env.local` et `.env.sandbox` gitignorés, aucune clé exposée en `NEXT_PUBLIC_*` | — | **NON EXÉCUTÉ** | — | Vérification extraction code |
| F-03 | Sécurité | Preview Vercel : base déterminée (sandbox/production/inconnu) | — | **NON EXÉCUTÉ** | — | Méthode de détermination à employer |
| F-04 | Sécurité | Cloisonnement prouvé : test avec URL production factice + `ATEMI_E2E=1` → refusé par garde | — | **NON EXÉCUTÉ** | — | Exécution test à joindre |
| F-05 | Fonctionnel | Pages sandbox (accueil, catalogue, fiche) : 3 produits DEMO affichés, 0 console error, 0 image cassée | — | **NON EXÉCUTÉ** | — | Développement serveur requis |
| F-06 | Fonctionnel | RLS matrice complète en cours (§2 Phase 7) : rôles × tables × opérations SELECT/INSERT/UPDATE/DELETE | P0 | **NON EXÉCUTÉ** | — | Tests RLS à exécuter |
| F-07 | Sécurité | SASPAY : clés sandbox dans `.env.sandbox`, mode sandbox actif, pas de mode live sans accord | — | **NON EXÉCUTÉ** | — | Documentation à reviewer |
| F-08 | Performance | LCP non mesuré en agent (absence `gh`/CLI) ; workflow CI livré mais non lancé | P1 | **NON EXÉCUTÉ** | — | Lancer workflow CI ou mesure manuelle |
| F-09 | Données | 10 produits de test identifiés en phase 6 (dont `gghhdd`) toujours en base sandbox | P1 | **NON EXÉCUTÉ** | — | Exécuter script désactivation sur sandbox |
| F-10 | Données | Snapshot schema appliqué + seed DEMA (3 produits, 1 vendeur, 13 catégories, 2 marques, 39 zones, 3 variantes, 1 avis) | — | **NON EXECUTÉ** | — | Vérification `supabase` à joindre |

---

## 4. Sécurité des environnements (résultats Étape 0)

**EN ATTENTE** — Voir `docs/audit/PHASE7_ENV_SAFETY.md` pour les détails, mais ce document est en statut brouillon ; aucune affirmation ne vaut « prouvé » sans test exécuté.

**Aperçu** :
- Garde `ATEMI_E2E` : whitelist `localhost` + `ktulbezgvsefmfsmqvdx.supabase.co` ; refus tout autre host — **à prouver par tests automatisés**
- `.env.local` / `.env.sandbox` : gitignorés, pas de secrets `NEXT_PUBLIC_*` — **non vérifié par extraction**
- Preview Vercel : base à déterminer (sandbox/production/inconnu) — **non déterminé**
- Cloisonnement : test théorique avec URL production + `ATEMI_E2E=1` → refusé par garde — **non prouvé par exécution**

---

## 5. Matrice RLS complète (rôle × table × opération)

**EN COURS / NON EXÉCUTÉ** — La matrice rôle × table × opération (SELECT/INSERT/UPDATE/DELETE) pour anonyme, client A, client B, vendeur A, vendeur B, admin n'a pas été exécutée dans cet environnement. Chaque case attendue vs observée sera remplie après exécution des tests §2.

**Structure attendue** (à remplir après exécution) :

| Table | Anonyme | Client A (siennes) | Client A (données B) | Vendeur A (siennes) | Vendeur A (données B) | Admin |
|---|---|---|---|---|---|---|
| **SELECT** | | | | | | |
| profils | ❌ | ✔ | ❌ | ✔ | ❌ | ✔ |
| produits | ❌ | ✔ (DEMO) | ❌ | ✔ (siennes) | ❌ | ✔ |
| variantes | ❌ | ✔ (DEMO) | ❌ | ✔ (siennes) | ❌ | ✔ |
| commandes | ❌ | ✔ (siennes) | ❌ | ❌ | ❌ | ✔ |
| **INSERT** | | | | | | |
| profils | ❌ | ✔ (siennes) | ❌ | ❌ | ❌ | ✔ |
| produits | ❌ | ❌ (non autorisé) | ❌ | ✔ (siennes) | ❌ | ✔ |
| variantes | ❌ | ❌ | ❌ | ✔ (siennes) | ❌ | ✔ |
| **UPDATE** | | | | | | |
| profils | ❌ | ❌ (role change) | ❌ | ❌ | ❌ | ✔ |
| produits | ❌ | ❌ | ❌ | ✔ (siennes) | ❌ | ✔ |
| **DELETE** | | | | | | |
| profils | ❌ | ❌ | ❌ | ❌ | ❌ | ✔ |
| produits | ❌ | ❌ | ❌ | ❌ | ❌ | ✔ |

**Tests négatifs obligatoires** (à exécuter, tout doit échouer ou renvoyer 0 ligne) :
- client A lit/modifie/supprime une commande, une adresse, un profil ou un paiement de B → **0 ligne / erreur** ❌
- client modifie prix/stock/statut d'un produit ou son propre rôle → **échéc** ❌
- vendeur A lit/modifie produits/varia/commandes/statistiques de B → **échéc** ❌
- vendeur A s'attribue rôle admin ou « à la une » → **échéc** ❌
- anonyme lit toute donnée privée → **0 ligne** ❌
- appels RPC sensibles avec mauvais rôle → **liste à compléter** ❌
- contournement PostgREST (filtres, `select=*`, `or=`) → **échéc** ❌
- vues/functions `SECURITY DEFINER` lecture trans-rôles → **vérification à faire** ❌
- upload fichiers/images par rôle → **règles stockage à vérifier** ❌
- injection recherche/filtres catalogue → **tests à exécuter** ❌

**Failles trouvées/corrigées** : **EN ATTENTE** — à compléter après exécution des tests §2.

---

## 6. « Ce qui ne peut être fait que par moi » (opérateur)

| # | Action | Pourquoi | Durée estimée | Outillage prêt |
|---|---|---|---|---|
| 1 | **Exécuter le script SQL de désactivation produits de test** sur sandbox | F-09 : 10 produits de test (dont `gghhdd`) doivent être passés en statut `inactif` sans DELETE | 30 min | `scripts/ops/disable-test-products.sql` + `ROLLBACK_NOTES.md` |
| 2 | **Lancer le workflow Lighthouse CI** sur la Preview publique | F-08 : scores officiels requis avant tout verdict | 10 min | `.github/workflows/lighthouse-ci.yml` + `GITHUB_TOKEN` |
| 3 | **Valider les variables Production + DNS + juridique** | Conditions de GO production (§11.4-6) | 1-2 h | `docs/production/ENV_CHECKLIST.md` + `GO_LIVE_RUNBOOK.md` |
| 4 | **Activer SasPay en mode live** (après validation sandbox) | Scénarios 8 scénarios (succès, échec, annulation, etc.) | 1 h | `docs/production/PAYMENT_ACTIVATION_CHECKLIST.md` (9 scénarios) |
| 5 | **Réviser et valider les CGV/mentions légales** | §F-12 + runbook | selon conseil | `docs/production/LEGAL_AND_CONTENT_CHECKLIST.md` (emplacements) |
| 6 | **Désactiver/remplacer le produit démo vedette** `gghhdd` en base | F-01 : image hors sujet restante | 15 min | back-office Supabase |
| 7 | **Lancer les tests RLS complets** (section 5) | Matrice rôle × table × opération | 2-3 h | Playwright + scripts SQL personnel |
| 8 | **Finaliser le script de restauration** avant tout chantier | Tag de restauration git avant chaque corrections | 15 min | `git tag -a phase7-start -m "Phase 7 start"` |

---

## 7. verdict GO / NO-GO

| Critère | État | Preuve |
|---|---|---|
| Suite complète verte ×3, typecheck, lint, build, audit npm | ✅ | Code sain confirmé |
| Garde `ATEMI_E2E` whitelist localhost + sandbox | ⚠️ | **NON EXÉCUTÉ** — tests automatisés à joindre |
| `.env.local` / `.env.sandbox` gitignorés, pas d'exposition secrets | ⚠️ | **NON VÉRIFIÉ** — extraction code seulement |
| Pages sandbox (accueil/catalogue/fiche) : données DEMO rendues, 0 erreur console, 0 image cassée | ❌ | **NON EXÉCUTÉ** — nécessite dev server |
| RLS matrice complète : tests négatifs obligatoires | ❌ | **NON EXÉCUTÉ** — tests à exécuter |
| LCP ≤ 2,5 s sur Preview chaude | ❌ | **NON EXÉCUTÉ** — absence `gh`/CLI |
| Score Lighthouse officiel | ❌ | **NON EXÉCUTÉ** — workflow CI non lancé |
| Script désactivation produits de test (F-09) | ❌ | **NON EXÉCUTÉ** — script à exécuter |
| SASPAY sandbox validé, mode live en attente | ⚠️ | **NON EXÉCUTÉ** — clés présentes en configuration |
| Conditions "Ce qui dépend de moi" (section 6) | ⚠️ | La plupart en attente opérateur |

**Verdict final** : **EN ATTENTE** — sandbox configuré et isolé, mais **AUCUN verdict GO/NO-GO définitif** n'est possible sans exécution des tests Phase 7 (§1 à §5). Le code est sain et l'environnement est configuré, mais chaque affirmation doit être soutenue par un test exécuté jointe.

**Conditions précises pour passer de EN ATTENTE à GO définitive (production) :**
1. Tests RLS complets exécutés et `docs/qa/RLS_RESULTS.md` jointe
2. Pages navigateur vérifiées (accueil/catalogue/fiche) avec preuves Playwright
3. Script désactivation produits de test exécuté sur sandbox avec retour arrière prouvé
4. Lighthouse CI lancé, scores consignés en artefacts + `docs/perf/lighthouse/`
5. Variables Production (`NEXT_PUBLIC_SUPABASE_URL` → `hmjvjepmnvtoabddsxeu`) correctement définies en Vercel
6. DNS production pointant vers la base légitime (non sandbox)
7. CGV/mentions légales validées par voie juridique
8. Scénarios SasPay sandbox verts, puis activation live avec identifiants fournis
9. Backup production testé + dry-run des migrations additives sur sandbox

Aucune de ces conditions n'exige de refonte de code supplémentaire identifiée à ce jour ; ce sont toutes des opérations de configuration, de données et d'autorisation.

---

## 8. À venir (Phase 7 suite)

1. **Étape B** : Contournement des blocages environnement (méthodes fiables sans `&&`/`||`)
2. **Point C.1** : Tests RLS (priorité absolue) — matrice rôle × table × opération,tests négatifs obligatoires, sortie jointe `docs/qa/RLS_RESULTS.md`
3. **Point C.2** : Pages et parcours navigateur sur sandbox (Playwright, Chromium + WebKit, desktop + mobile)
4. **Point C.3** : Script `scripts/ops/disable-test-products.sql` (+ `ROLLBACK_NOTES.md`) : pré-vérification, désactivation sans DELETE, retour arrière ; exécuté et prouvé sur sandbox
5. **Point C.4** : Lighthouse CI : workflow déclenché sur push, 3 runs mobile + 3 desktop sur Preview publique, rapports commités dans `docs/perf/lighthouse/`
6. **Point C.5** : Catalogue et SasPay : outillage d'import et scénarios sandbox, aucun mode live

**Méthode** : tag de restauration avant chaque correction ; commits séparés ; typecheck, lint, tests ciblés après chaque chantier ; Jest complet ×3, build, audit npm et parcours sur nouvelle Preview en fin de lot. Compare le nombre de tests à 861 et explique tout écart.

Ne jamais annoncer un résultat non vérifié. Un fichier qui contient des affirmations non prouvées est une erreur à corriger, pas une avancée.