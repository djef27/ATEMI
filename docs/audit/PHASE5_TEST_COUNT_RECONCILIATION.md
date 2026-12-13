# Phase 5 §3.1 — Réconciliation du compteur de tests (848 → 839)

**Preuve :** `git diff --name-status 4c9261c HEAD` (fin Phase 3 → tête Phase 4) sur les fichiers de tests, comptage des `it(` / `it.each` dans les versions avant/après (`git show`), et sorties Jest des phases 3 (137 suites / 848 tests) et 4 (139 suites / 839 tests, ×3 runs).

## Changements de fichiers de tests entre `4c9261c` et la tête Phase 4

| Fichier | Statut git | Avant | Après | Δ tests |
|---|---|---|---|---|
| `src/lib/__tests__/image-loader.test.ts` | **D** (supprimé) | 7 `it` + 1 `it.each` (7 cas) = **14 tests** | — | **−14** |
| `src/lib/__tests__/image-config.test.ts` | **A** (ajouté, §4.3) | — | 3 `it` | **+3** |
| `src/components/__tests__/a11y/phase4-hydration-header.test.tsx` | **A** (§4.2) | — | 1 `it` | **+1** |
| `src/components/__tests__/a11y/phase4-hydration-footer.test.tsx` | **A** (§4.2 fix) | — | 1 `it` | **+1** |
| `src/lib/__tests__/design/velvety-fusion.test.ts` | M | 13 `it` | 13 `it` | 0 |
| `src/lib/__tests__/design/design-doc-code-consistency.test.ts` | M | 7 `it` | 7 `it` | 0 |

**Arithmétique :** 848 − 14 + 3 + 1 + 1 = **839** ✓ · Suites : 137 − 1 + 3 = **139** ✓. L'écart est entièrement expliqué.

## Pourquoi la suite `image-loader` a été supprimée

Le loader custom `src/lib/image-loader.ts` a été supprimé au §4.3 parce qu'il cassait l'optimisation : avec un loader custom, l'endpoint `/_next/image` répondait 404 dans cette version de Next (vérifié par requête directe), et le paramètre `?width=` qu'il ajoutait était ignoré par l'endpoint Supabase `object` (340 Ko servis à toutes les largeurs — mesuré). Le code mort et ses tests ont été retirés ; l'allowlist d'hôtes est désormais portée par `remotePatterns` dans `next.config.mjs` (seul `*.supabase.co/storage/v1/object/public/**` est optimisable).

## Couverture restaurée (Phase 5)

Les 14 tests supprimés couvraient : assets locaux inchangés (sans objet — comportement par défaut de l'optimiseur), routage Supabase (remplacé par les 3 tests `image-config`), et **rejets de sécurité** (Unsplash, Pexels, hôtes malveillants, schémas `javascript:`/`data:`/`blob:`, URL malformée). Ces assertions de rejet sont restaurées dans `image-config.test.ts` (Phase 5) : 9 cas rejetés + 1 cas accepté, évalués contre les valeurs réellement extraites de `next.config.mjs` (`protocol`, suffixe d'hôte, préfixe de chemin). Elles ne testent pas l'optimiseur en conditions réelles (couvert par les parcours navigateur) mais verrouillent la configuration.

**Conclusion :** aucune couverture n'a été retirée pour faire passer la suite. Les deux fichiers design modifiés conservent le même nombre de tests (assertions mises à jour pour les nouveaux mécanismes : polices auto-hébergées, chargement `@font-face`), et les assertions de sécurité perdues avec le loader sont restaurées au niveau config. Aucun test supprimé sans justification : la seule suppression correspond à du code supprimé au §4.3 pour cause mesurée (endpoint 404 + paramètre ignoré).
