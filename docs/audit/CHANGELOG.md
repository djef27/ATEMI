# ATEMI — Journal de l’audit

Toutes les entrées sont datées et vérifiables par une commande ou un fichier du dossier `docs/audit/`.

## 2026-11-30 — Phase 1 : ouverture de l’audit

- **Action** : vérification de l’état Git puis création de la branche isolée.
  - Avant : branche `fix/saspay-integration`, 53 fichiers suivis modifiés, `src/app/icon.svg` supprimé, `public/icon.svg` non suivi, nombreux fichiers non suivis conservés.
  - Après : branche `audit/hardening-refactor`.
  - Vérification : `git branch --show-current` → `audit/hardening-refactor`.
  - Aucune modification ni suppression des fichiers préexistants.
- **Action** : tentative de relecture des documents d’audit au début de session.
  - Résultat : `docs/audit/AUDIT.md`, `PLAN.md`, `CHANGELOG.md` n’existaient pas. Création de ce dossier.
- **Action** : six audits parallèles en lecture seule (aucun serveur lancé, aucune requête distante, aucune valeur de secret lue).
  - Architecture/configuration : 21 constats (`ARCH-001` … `ARCH-021`).
  - Auth/autorisations : 7 constats (`AUTH-001` … `AUTH-007`).
  - Supabase/RLS : 7 constats (`DB-001` … `DB-007`).
  - API/validation : 10 constats (`API-001` … `API-010`).
  - Paiements/webhooks : 15 constats (`PAY-001` … `PAY-015`).
  - Logique métier : 18 constats (`BIZ-001` … `BIZ-018`).
  - UX/images/SEO/accessibilité : 45 constats (`UX-01` … `UX-45`).
  - Vérification : rapports reçus des six sessions d’audit, consolidés dans `docs/audit/AUDIT.md`.
- **Action** : rédaction des livrables de la Phase 1.
  - Fichiers : `docs/audit/AUDIT.md` (123 constats : 5 CRITIQUE, 32 ÉLEVÉ, 60 MOYEN, 26 FAIBLE), `docs/audit/PLAN.md` (plan priorisé et statuts), `docs/audit/CHANGELOG.md` (present file).
  - Vérification : lecture des trois fichiers après écriture.
- **Non fait** : aucun correctif applicatif, aucune migration SQL appliquée, aucun test/lint/typecheck/build relancé, aucun appel provider, aucun déploiement, aucune rotation de secret, aucune donnée modifiée.
- **Arrêt** : Phase 1 terminée ; attente de la validation du propriétaire avant la Phase 2.

## 2026-11-30 — Phase 2 : lancement de la sécurisation

- **Action** : validation du plan de Phase 1 reçue du propriétaire.
- **Action** : ouverture de cinq chantiers locaux disjoints, sans commit, sans accès production et sans migration appliquée :
  - auth/middleware/CSRF/cron/global-error (`AUTH-002`, `AUTH-003`, `AUTH-006`, `API-008`, `UX-16`) ;
  - API/rate limiting/validation (`API-001`, `API-004` à `API-010`) ;
  - paiements/webhooks/idempotence (`PAY-001` à `PAY-014`, `API-002`, `API-003`) ;
  - configuration/secrets/images/UI (`ARCH-001`, `ARCH-005`, `ARCH-006`, `ARCH-007`, `UX-01`, `UX-25`) ;
  - préparation SQL RLS/rôles non appliquée (`DB-001` à `DB-007`, `AUTH-001`).
- **Règle appliquée** : chaque correction doit être précédée d’un test échouant puis suivie d’un test passant, avec sortie exacte consignée.
- **Résultat des cinq chantiers (tests écrits avant correction, `FAIL` observé, puis `PASS` après correction)** :
  - Auth/middleware : `AUTH-002` (`middleware-active-account.test.ts` : 3 échecs → 4/4 réussite), `AUTH-003`/`API-008` (`auth-origin.test.ts` : 2 échecs → 5/5), `AUTH-006`/`API-007` cron (`cleanup-trash/__tests__/route.test.ts` : 1 échec → 7/7), `UX-16` (`global-error.test.tsx` : 1 échec → 2/2).
  - API : `API-001`/`AUTH-004` (`request-platform-trust.test.ts` : 2 échecs → 4/4), `API-005` (`admin/vendeurs/[id]/__tests__/route.test.ts` : 2 échecs → 2/2), `API-006` (`vendor/__tests__/mutation-rate-limit.test.ts` : 7 échecs → 8/8), `API-004`/`API-007` (`notifications/__tests__/dispatch-security.test.ts` : 4 échecs → 4/4), `API-009` (`content-engine/__tests__/body-validation.test.ts` : 8 échecs → 9/9), `API-010` (`error-disclosure.test.ts` : échec → 2/2).
  - Paiements : `PAY-002` (7 échecs → 7/7), `PAY-005` (2 échecs → 3/3), `API-002` (`payment-initiate-idempotency-replay.test.ts` : échec → 1/1), `API-003` (7 échecs → 8/8), `PAY-012` (module absent → 4/4), `PAY-013` (2 échecs → 5/5), `PAY-001` (3 échecs → 3/3), `PAY-014` (1 échec → 3/3), `PAY-003` (fichier absent → 1/1). total 9 suites / 35 tests au vert.
  - Config/UI : `ARCH-001` (`arch001-secret-artifact.test.ts` : échec → 1/1 ; fichier déplacé hors dépôt sans lecture de son contenu), `ARCH-005` (3 échecs → 5/5), `ARCH-006`/`UX-25` (`image-loader.test.ts` : 9 échecs → 13/13), `ARCH-007` (route absente → 4/4), `UX-01` (`product-gallery.test.tsx` : échec → 1/1).
  - SQL : `DB-001` à `DB-007` + `AUTH-001` (`migration-guard.test.ts` : 12 échecs → 12/12) ; `PAY-003` (`payment-invariants-migration.test.ts` : échec → 1/1). Les deux migrations sont **non appliquées**.
- **Action** : mise à jour des assertions legacy devenues contradictoires (`src/lib/__tests__/security/audit-fixes.test.ts`) pour exiger `VERCEL=1` avant d’accepter `x-vercel-forwarded-for` et pour refléter les gardes strictes `pending_payment` de `PAY-002`.
- **Action** : vérification globale après intégration, sans serveur ni accès distant :
  - `npm run typecheck` → exit 0, aucune erreur.
  - `npm run lint` → `✔ No ESLint warnings or errors`, exit 0 (avertissement de dépréciation de `next lint` uniquement).
  - `npm test -- --runInBand` → `Test Suites: 68 passed, 68 total`, `Tests: 605 passed, 605 total`, `Time: 129.532 s`.
  - `npm run build:clean` → exit 0, build complet généré.
- **Précision sur les commits** : les fichiers source déjà modifiés avant l’audit et également touchés par les correctifs sont commités avec leur état courant ; aucun changement préexistant n’a été écrasé ni supprimé. Les autres fichiers préexistants modifiés/non suivis restent dans l’arbre de travail, inchangés.
- **Non fait / non vérifié** : aucune migration appliquée, aucune RLS modifiée en production, aucun secret affiché ni rotation effectuée, aucune configuration de paiement réel, aucune opération financière, aucun déploiement. L’effet runtime des migrations, le comportement réel des providers et des intégrations tierces restent `NON VÉRIFIÉ` (tests unitaires/mockés uniquement).

## À consigner lors des phases suivantes

Pour chaque correctif : ID du constat, criticité, fichiers modifiés, test ajouté, commande de vérification exacte et sortie observée, puis statut dans `PLAN.md`.
