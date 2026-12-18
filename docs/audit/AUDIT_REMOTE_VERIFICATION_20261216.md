# Addendum d'audit — vérification remote (2026-12-16)

> **Nature** : complément **mesuré** de `docs/audit/FINAL_PROJECT_AUDIT.md`, qui est un
> audit **statique** (lecture de fichiers locaux). Le présent addendum confronte chaque
> affirmation de l'audit à l'**état réel de la production Supabase**
> (`hmjvjepmnvtoabddsxeu`), lu exclusivement en lecture seule via le MCP
> `supabaseAtemiProductionReadonly` (`read_only=true`).
>
> **Aucun SQL d'écriture n'a été exécuté.** Aucun secret n'est reproduit ici.
> Serveur secondaire `supabase` (`ktulbezgvsefmfsmqvdx`) : non touché.

---

## 1. Méthode

| Élément | Valeur |
|---|---|
| Outil | MCP `supabaseAtemiProductionReadonly` (15 outils, lecture seule) |
| Requêtes | `supabase_migrations.schema_migrations`, `pg_proc`, `pg_policies`, `pg_class`, `information_schema`, `has_function_privilege`, `has_table_privilege` |
| Comparaison | registre distant ↔ fichiers `supabase/migrations/*.sql` locaux |
| Date | 2026-12-16 |

---

## 2. Écart migrations local ↔ distant — MESURÉ

- Fichiers locaux : **52**
- Entrées au registre distant : **47**
- Dernière migration distante : `20261205090000`
- Fichiers locaux **sans** entrée distante (donc non appliqués) : **5**

```
20261206100000  saspay_checkout_sessions
20261212120000  (cosmetic catalog)
20261213120000  (cosmetic catalog)
20261215120000  harden_rpc_privileges
20261216120000  fix_claim_pending_whatsapp_notifications
```

- Fichiers distants **sans** fichier local : **aucun** (pas d'ancrage perdu).

### 2.1 Correction de l'audit statique

`FINAL_PROJECT_AUDIT.md` §2 listait **8** migrations « non appliquées »
(`20261011120000`, phase2 ×2, `20261130140000`, ux35, biz005, cosmetic_catalog, …).

**Mesure : 6 de ces 8 sont en réalité au registre distant.** L'écart réel est de **5**,
et il ne recouvre que partiellement la liste de l'audit.

| Liste audit statique | État réel (registre distant) |
|---|---|
| `20261011120000` | ✅ appliquée |
| phase2 ×2 | ✅ appliquées |
| `20261130140000` | ✅ appliquée |
| ux35 | ✅ appliquée |
| biz005 | ✅ appliquée |
| cosmetic_catalog | ⚠️ **partiel** : `20261212120000` et `20261213120000` absentes |
| autres | ⚠️ `20261206100000` (SasPay) absente |

**Conséquence** : le vrai chantier migrations n'est pas « appliquer 8 migrations » mais
« appliquer 5 migrations », dont 2 sont des **no-op mesurés** (voir §4).

---

## 3. Bug P0 `claim_pending_whatsapp_notifications` (42803)

### 3.1 Ce que dit l'audit statique

> Le corps utilisait `update … returning jsonb_agg(…)` → SQLSTATE 42803
> (aggregate functions are not allowed in RETURNING) → fonction inutilisable.

### 3.2 Ce qui est mesuré en prod

Requête : `select prosrc from pg_proc … where proname='claim_pending_whatsapp_notifications'`.

**Le corps réel de la production est :**

```sql
with claimed as (
    update public.notifications n
    set status = 'sending', updated_at = now()
    where n.id in (
        select sub.id from public.notifications sub
        where sub.channel = 'whatsapp'
          and ( (sub.status = 'pending' and (sub.next_retry_at is null or sub.next_retry_at <= now()))
             or (sub.status = 'sending' and sub.updated_at < now() - interval '2 minutes') )
        order by sub.created_at asc
        limit v_limit
        for update skip locked
    )
    returning n.id, n.recipient_phone, n.message, n.attempts
)
select jsonb_agg(jsonb_build_object('id', id, 'recipient_phone', recipient_phone,
         'message', message, 'attempts', attempts))
into v_rows
from claimed;

return coalesce(v_rows, '[]'::jsonb);
```

Vérifications détaillées sur `prosrc` :

| Indicateur | Valeur en prod |
|---|---|
| `lower(prosrc) like '%returning jsonb_agg%'` | **false** |
| `lower(prosrc) like '%for update%'` | true |
| `lower(prosrc) like '%skip locked%'` | true |
| `has_function_privilege('anon', …, 'EXECUTE')` | **false** |
| `has_function_privilege('authenticated', …, 'EXECUTE')` | **false** |
| `has_function_privilege('service_role', …, 'EXECUTE')` | true |

### 3.3 Verdict

**Le bug P0 n'existe PAS en production.** La fonction prod est la version corrigée
(CTE `claimed`, agrégat calculé après coupure, hors `RETURNING`) et est utilisable.

### 3.4 Dérive réelle (nouveau constat)

| Artefact | Contenu |
|---|---|
| Fichier local `supabase/migrations/20260911130000_notification_dispatcher.sql:86` | `returning jsonb_agg(…)` → **cassé** |
| État prod | **corrigé** |
| Migration de fix `20261216120000` | identique en sémantique à la prod |

**La prod a été corrigée manuellement, hors chaîne de migrations.** Aucune migration du
registre distant ne provoque cet état (la seule qui modifie la fonction est
`20260911130000`, qui contient le code bugué).

Conséquences :
1. **Sur une base neuve** (sandbox, reset), l'application séquentielle des migrations
   produirait la fonction **cassée** jusqu'à l'application de `20261216120000`.
2. Appliquer `20261216120000` sur la prod serait **sans effet fonctionnel**
   (remplacement `CREATE OR REPLACE` par un corps sémantiquement équivalent) et
   **alignerait le registre** sur l'état réel.
3. L'audit avait raison sur le risque, à tort sur l'état courant.

**Recommandation** : appliquer `20261216120000` (sandbox d'abord, puis prod après
autorisation écrite) — non pas pour corriger un incident, mais pour **fermer la dérive**.

---

## 4. Les 5 migrations non appliquées — impact mesuré

### 4.1 `20261215120000_harden_rpc_privileges` → **no-op anti-dérive**

Migration : révoquer `EXECUTE` sur `confirm_full_payment`, `confirm_deposit_payment`,
`restore_order_stock`, `release_expired_order_reservations` ; ne laisser que `service_role`.

**Mesure en prod** (`has_function_privilege`) :

| Fonction | anon | authenticated | service_role |
|---|---|---|---|
| `confirm_full_payment` | **false** | **false** | true |
| `confirm_deposit_payment` | **false** | **false** | true |
| `restore_order_stock` | **false** | **false** | true |
| `release_expired_order_reservations` | **false** | **false** | true |

**L'état cible est déjà atteint.** La migration ne changera rien aujourd ; son seul
intérêt est d'empêcher une dérive future (et d'être tracée au registre).
Noter que son en-tête affirme à tort que `claim_pending_whatsapp_notifications` est
cassée (§3) — **à corriger dans le commentaire** avant application.

### 4.2 `20261206100000_saspay_checkout_sessions` → **non bloquante (provider = kkiapay)**

- Table absente de la prod : mesurée (`information_schema.tables` → `[]`).
- Code local référence la table : `src/app/api/payment/initiate/route.ts` (5 sites),
  `src/lib/payment/saspay-reconciliation.ts` (6 sites).
- **Provider réellement actif en prod** : mesuré sur l'endpoint public
  `GET /api/payment/methods?country=BJ` →
  `{"provider":"kkiapay","paymentMethods":[{"id":"mobile_money","enabled":true}]}`.

**Risque actuel : nul.** Risque latent : si `PAYMENT_PROVIDER` bascule sur `saspay`
sans appliquer la migration, les routes SasPay échoueront (`relation does not exist`).

### 4.3 `20261212120000` + `20261213120000` (catalogue cosmétique) → **dégradation propre mesurée**

Tables absentes de la prod : `brands`, `category_attributes`, `attribute_values`,
`product_attribute_values`, `product_variants`, `product_reviews`,
`product_delivery_zones` (mesuré : `information_schema.tables` → `[]`).

Le code les référence (18 sites), **mais chaque accès est enveloppé** :

- `src/app/products/page.tsx:117-130` → `try { probe } catch { cosmeticColumnsAvailable = false }`
  + facettes masquées (`facets = []`, « no facet is ever fabricated »).
- `src/app/products/[slug]/page.tsx:202-264` → chaque `promise` est en `try/catch` et
  renvoie `[]` (variantes, attributs, avis, zones de livraison).

**Risque mesuré : aucune erreur serveur**, catalogue fonctionnel en mode dégradé
(filtres cosmétiques et avis simplement absents).

### 4.4 Colonne `featured` → **repli mesuré**

- Colonne **absente** de `products` en prod (mesurée : seul `updated_at` existe parmi
  `featured/is_featured/sales_count/updated_at`).
- `src/lib/supabase/queries.ts:75` embarque `featuredColumnAvailable()` : probe
  `select('featured').limit(1)`, en échec → `featured=false`, aucun produit éligible.

**Risque mesuré : nul** (le commentaire du code documente d'ailleurs explicitement
ce repli : « back to `featured=false` (nothing eligible) when it is absent »).

---

## 5. Revue RLS / privilèges (étape 2 du runbook)

### 5.1 `search_path` des `SECURITY DEFINER`

Requête : toutes les fonctions `prosecdef` de `public`, test
`proconfig` ne contenant pas `search_path=`.

**Mesure : 0 fonction `SECURITY DEFINER` sans `search_path`.**

→ L'étape §5.3 de `FINAL_PROJECT_AUDIT.md` (« poser `search_path` sur
`confirm_full_payment` / `create_order_with_integer_xof_amounts` ») est **déjà satisfaite
en prod**. À vérifier toutefois sur le sandbox, qui n'a peut-être pas subi le même
traitement.

### 5.2 Tables sans aucune policy alors que RLS est activé

Requête : `pg_class.relrowsecurity = true` sans correspondance dans `pg_policies`.

→ **0 table** dans ce cas (aucune table « RLS activé mais aucune policy »).

### 5.3 Privilèges table pour `anon` / `authenticated` — matrice complète

Requête : `has_table_privilege` pour `SELECT/INSERT/UPDATE/DELETE` × `anon`/`authenticated`
sur les **25 tables** de `public`.

**Résultat agrégé :**

| Tables | RLS | `anon` SELECT | `anon` INSERT/UPDATE/DELETE |
|---|---|---|---|
| `orders`, `payments`, `order_items`, `notifications` | ✅ true | **false** | **false** |
| 21 autres (dont `products`, `profiles`, `vendors`, `ai_providers`, `scripts`, `system_settings`, …) | ✅ true | true | **true** |

### 5.4 Inventaire des 66 policies (lecture intégrale de `pg_policies`)

**Aucune policy n'accorde une écriture à `anon`.** La lecture `anon` n'existe que sur 4
périmètres, tous correctement bornés :

| Table | Policy | `qual` |
|---|---|---|
| `products` | `products_public_read` (public, SELECT) | `status = 'active' AND deleted_at IS NULL` |
| `categories` | `categories_public_read` (anon+authenticated) | lecture publique |
| `delivery_zones` | `delivery_zones_public_read` (anon+authenticated) | lecture publique |
| `product_images` | `product_images_public_read` (anon+authenticated) | lecture publique |
| `order_items` | `order_items_customer_read` (**public**, SELECT) | `is_customer_of_order(order_id)` → **borné aux commandes du caller, pas une fuite** |

**Écritures — toutes fermées aux clients non autorisés :**

| Périmètre | Contrôle mesuré |
|---|---|
| admin | `is_admin()` (14 policies `*_admin_all`) |
| service | `auth.role() = 'service_role'` (10 policies `service_all_*`) |
| vendeur | `vendor_id = get_my_vendor_id()` (insert/update/delete/read `products`, `order_items`, `vendors`) |
| client | `customer_id = auth.uid()` (`orders`), `EXISTS` commande à `auth.uid()` (`payments`, `notifications`), `is_customer_of_order(order_id)` (`order_items`) |
| profil | `id = auth.uid()` (insert/update/select `profiles`) |
| chauffeur | `recipient_driver_id IN (… profile_id = auth.uid())` (`notifications`), `deliveries_driver_update` |

> **Remarque méthodologique** : 10 tables ont des policies en `roles='public'`
> (`admin_all_*` / `service_all_*`). Le `roles` seul serait trompeur — la restriction
> est dans le `qual` (`is_admin()` / `auth.role() = 'service_role'`), qui échoue pour
> `anon`. Juger sur le `roles` aurait donné un faux positif.

### 5.5 Verdict de l'étape 2

| Critère du runbook §2 | Verdict |
|---|---|
| RLS activée sur chaque table concernée | ✅ **25/25** |
| Lecture anon limitée (produits actifs non supprimés) | ✅ `status='active' AND deleted_at IS NULL` |
| Avis `approved` uniquement / attributs / variantes / marques | ⏸️ **tables absentes de la prod** — à réviser après l'étape 3 |
| Écritures admin ou vendeur propriétaire (`is_admin()`, `get_my_vendor_id()`) | ✅ vérifié sur toutes les tables existantes |
| GRANT : `anon`/`authenticated` lecture seule, **aucune écriture anon** | ⚠️ **partiel** — voir 5.6 |

**Verdict : PASS avec réserve.** L'accès *effectif* est correct partout ; la réserve
porte sur le niveau GRANT (5.6).

### 5.6 Réserve — écart au niveau GRANT (défense en profondeur)

Le runbook exige littéralement « aucune écriture anon ». Or **21 tables sur 25
accordent à `anon` les privilèges `INSERT`/`UPDATE`/`DELETE` au niveau GRANT**,
dont `products`.

- **Effet actuel : nul.** RLS est activée sur les 25 tables et aucune policy n'ouvre
  l'écriture à `anon` → PostgreSQL applique le deny par défaut.
- **Risque :** si RLS venait à être désactivée (`ALTER TABLE … DISABLE ROW LEVEL SECURITY`)
  ou si une policy permissive était ajoutée par erreur, l'exposition serait **immédiate et
  totale** sur ces 21 tables, sans autre barrière.
- **Remédiation proposée (non exécutée — nécessite autorisation, cf. §6) :**
  `REVOKE INSERT, UPDATE, DELETE ON <table> FROM anon;` sur les 21 tables, pour aligner
  le GRANT sur le critère du runbook et rendre la protection indépendante de RLS.

> Je ne l'ai **pas** exécuté : c'est une écriture en production, hors des étapes 2+3
> autorisées aujourd'hui.

---

## 6. Synthèse : ce qui reste réellement à faire

| # | Élément | État audit statique | État mesuré | Action restante |
|---|---|---|---|---|
| 1 | Bug P0 42803 | « bloquant, à corriger » | **absent de la prod** | appliquer `20261216120000` pour fermer la dérive (sandbox → prod 🔒) |
| 2 | 8 migrations non appliquées | bloquant | **5 réelles**, 2 no-op | appliquer les 5 (sandbox d'abord, prod 🔒) |
| 3 | `search_path` RPC | manquant | **déjà présent** (34/34) | rien en prod ; vérifier le sandbox |
| 4 | Durcissement RPC | à faire | **état cible déjà atteint** | appliquer `20261215120000` en no-op tracé (🔒 prod) |
| 5 | Vérifs runtime | à faire | en cours | typecheck / lint / tests ×3 / build / audit |
| 6 | Table SasPay absente | non signalé | **latent** (provider = kkiapay) | appliquer `20261206100000` avant tout basculement provider |
| 7 | Dérive migration↔prod | non signalé | **confirmée** (fix manuel non tracé) | tracer l'état réel au registre |

### Portes 🔒 toujours actives

Conformément à `docs/production/GO_LIVE_RUNBOOK.md` (étapes 1-8) et aux règles de
recette Atémi : **aucune migration, aucun déploiement, aucun DNS, aucun paiement réel
et aucun secret** sans autorisation écrite séparée du propriétaire. Le présent addendum
ne contient que des lectures.

---

## 7. Preuves (requêtes exécutées, lecture seule)

Toutes exécutées via `tools["supabaseAtemiProductionReadonly"].execute_sql` :

1. `select version, name from supabase_migrations.schema_migrations order by version` → 47 lignes, dernière `20261205090000`.
2. Différentiel local/distant effectué localement sur la liste des versions → 5 orphelines locales, 0 orpheline distante.
3. `select column_name … from information_schema.columns where table_name='products' and column_name in ('featured',…)` → `updated_at` seul.
4. `select table_name from information_schema.tables where table_name in ('saspay_checkout_sessions','brands',…)` → `[]`.
5. `select p.proname, has_function_privilege('anon'|'authenticated'|'service_role', p.oid, 'EXECUTE') …` → tableau §4.1 et §3.2.
6. `select prosrc … where proname='claim_pending_whatsapp_notifications'` → corps CTE (§3.2).
7. `select … p.prosecdef … where p.prosecdef` + test `proconfig` → 0 sans `search_path`.
8. `pg_class.relrowsecurity` anti-joignant `pg_policies` → 0 table orpheline.
9. `GET https://atemi-preview.vercel.app/api/payment/methods?country=BJ` → `provider: kkiapay`.

Aucune écriture. Aucun secret affiché. Serveur `supabase` (`ktulbezgvsefmfsmqvdx`) non sollicité.

---

## 8. Constats sur le dépôt local (audit net)

### 8.1 Échec de build corrigé — `jest.setup.ts`

La suite de vérification (`typecheck && lint && tests ×3 && build && audit`) a **échoué
à l'étape build** :

```
Failed to compile.
./jest.setup.ts:34:30
Type error: A 'return' statement can only be used within a function body.
> 34 |   if (LOCAL_HOSTS.has(host)) return;
```

- **Cause** : la garde `ATEMI_E2E` utilisait `return` au **niveau module**, hors corps de
  fonction — illégal en TypeScript/JS.
- **Pourquoi le typecheck ne l'a pas vu** : `tsconfig.typecheck.json` n'incluait que
  `next-env.d.ts` et `src/**`, donc `jest.setup.ts` (racine) y échappait.
- **Correctifs** :
  1. `jest.setup.ts` — condition de refus reformulée
     (`if (!LOCAL_HOSTS.has(host) && host !== SANDBOX_HOST) { throw … }`),
     sémantique identique : hôte allowé → rien ; refusé → `throw`.
  2. `tsconfig.typecheck.json` — `jest.setup.ts` ajouté à `include`, pour que cette
     classe d'erreur soit détectée en amont et non plus seulement par `next build`.

### 8.2 Dérive du miroir sandbox corrigée

`scripts/supabase-sandbox.mjs` exige que `supabase/sandbox-project/supabase/migrations/`
soit **identique octet à octet** à `supabase/migrations/`
(`copyGeneratedMigration` lève une erreur en cas d'écart) et régénère le miroir au lancement.

Écarts mesurés avant correction :

| Écart | Détail |
|---|---|
| 2 fichiers manquants | `20261212120000_cosmetic_catalog.sql`, `20261213120000_product_featured_flag.sql` (+ `20261215120000`, `20261216120000` déjà recopiés) |
| 1 fichier divergent | `20260827190000_security_hardening.sql` : miroir = version **garnie** (`DO $$ … IF to_regprocedure(…) IS NOT NULL THEN REVOKE …`), source = `REVOKE` **nue** |

**Verdict sur la divergence** — mesures :

- `create_delivery_when_ready()` **existe en prod** (mesurée via `pg_proc`).
- Elle est **absente du baseline sandbox** `20260827000000_initial_schema.sql`, alors que
  les 4 autres fonctions visées par la même migration y sont présentes.
- **Aucune migration** ne crée cette fonction (seules des références en commentaire).

Donc, sur un sandbox neuf, la `REVOKE` **nue échouerait** (`function does not exist`),
tandis que la version **garnie fonctionne dans les deux cas**.

**Décision** : la version garnie a été reportée sur la source
(`supabase/migrations/20260827190000_security_hardening.sql`), rendant les deux fichiers
identiques. Effets :

- prod : **inchangée** (migration déjà appliquée ; le contenu d'un fichier appliqué n'est
  pas ré-exécuté par le CLI Supabase, qui suit les versions, pas les empreintes) ;
- sandbox neuf : devient **amorçable** (c'était le cas avant) ;
- `scripts/supabase-sandbox.mjs` : **redevient exécutable** (plus d'écart).

Vérification finale : `source=52 miroir=53, ecarts=0`, l'écart résiduel étant la baseline
`20260827000000_initial_schema.sql` générée à partir de `supabase/migration_backup/`
(attendue par conception, ligne 80 du script).

> **Point d'attention pour le propriétaire** : cela modifie le contenu d'une migration
> déjà appliquée à la prod. C'est réversible (un fichier) et sans effet sur la base
> existante, mais la décision mérite d'être validée.

### 8.3 Nettoyage `.gitignore`

Ajout d'une section dédiée aux artefacts locaux (jamais du code projet) :
`.playwright-mcp/` (83 fichiers de captures), `.agents/` (499 fichiers de skills),
`.hallmark/`, `.hermes/`, `.vscode/` (config MCP avec endpoint `127.0.0.1`),
`.mcp.json` conservé et committé (aucun secret, utile à l'équipe),
`install-windows.ps1` (installe une autre application, hors périmètre projet),
`start-dev.bat` / `start-dev-safe.cmd` (chemins machine en dur),
`test-atemi-guard.js` (doublon du test Jest).

### 8.4 Scan de secrets

Les 27 fichiers à committer ont été scannés sur motifs
(`sk_live_`, `eyJhbGciOi`, `SUPABASE_SERVICE_ROLE` avec valeur, `BREVO_API_KEY` avec
valeur, `AKIA…`) : **0 valeur de secret**. Tous les hits sont des **noms de variables**,
des statements SQL `GRANT … TO service_role`, de la documentation, ou un fixture de test
(`'production-service-role-key'`).

`check-ignore` confirme que `.env*` (dont `.env.sasspay`, qui contient bien
`SASPay_API_KEY` / `SASPay_WEBHOOK_SECRET`) est **ignoré** : `exit=0`.

### 8.5 Suite de vérification — 1re passe (avant correction du build)

| Étape | Résultat |
|---|---|
| `npm run typecheck` | ✅ aucune sortie (`tsc --noEmit`) |
| `npm run lint` (`eslint src`) | ✅ aucune sortie = 0 erreur / 0 warning |
| Jest ×1 | ✅ `Test Suites: 141 passed, 141 total` / `Tests: 861 passed, 861 total` (475.829 s) |
| Jest ×2 | ✅ `141 passed` / `861 passed` (215.939 s) |
| Jest ×3 | ✅ `141 passed` / `861 passed` (223.858 s) |
| `npm run build` | ❌ **échec** — `jest.setup.ts:34` (corrigé, §8.1) |

> Les avertissements `act(...)` React et les `console.error` des tests sont des
> **bruits connus** : les suites sont vertes malgré eux (861/861).

### 8.6 Suite de vérification — passe finale (état committé, 2026-12-16)

Chaîne unique `typecheck && lint && tests ×3 && build && audit && CHAIN_OK_MARKER`
(sortie complète : `sh_27f82d148001X0RVZTfyCfSqgN.out`) :

| Étape | Résultat |
|---|---|
| `npm run typecheck` | ✅ aucune sortie (`tsc --noEmit`) |
| `npm run lint` (`eslint src`) | ✅ 0 erreur / 0 warning |
| Jest ×1 | ✅ `141 passed` / `861 passed` (659.226 s) |
| Jest ×2 | ✅ `141 passed` / `861 passed` |
| Jest ×3 | ✅ `141 passed` / `861 passed` |
| `npm run build` | ✅ `✓ Compiled successfully in 2.1min`, `81/81` pages |
| `npm audit --omit=dev` | ✅ `found 0 vulnerabilities` (override `semver` 7.8.6) |
| `CHAIN_OK_MARKER` | ✅ **affiché** = preuve que chaque maillon est sorti à 0 |

> Le `Exit code:1` affiché par PowerShell est un artefact de bruit stderr
> (`NativeCommandError`), isolé et reproduit : la même chaîne avec redirection
> `2>&1` rend `CHAIN_EXIT=0` et le marqueur ne s'affiche que si `npm audit` rend 0.

---

## 9. Étape 3 — exécution sur le sandbox `ktulbezgvsefmfsmqvdx` (2026-12-16)

Périmètre autorisé par le propriétaire : **étape 2 + étape 3** du
`docs/production/GO_LIVE_RUNBOOK.md`. Étape 4 (migrations en production) et étape 6
(déploiement Vercel) **non autorisées** — aucune écriture vers `hmjvjepmnvtoabddsxeu`.

### 9.1 Méthode (sans Docker, sans pile locale)

- Canal unique de lecture/écriture sandbox : `supabase db query --linked --file <sql>`
  (Management API — `supabase db dump` et la pile locale exigent Docker Desktop, arrêté).
- État de départ mesuré : **registre `supabase_migrations.schema_migrations absent`**
  (d'où `remote:""` dans `supabase migration list`), baseline `20260827180000` = no-op.
- `supabase db push --dry-run` → **EXIT=0, 52 migrations listées, `upToDate:false`**
  (prouve que le CLI voit 52 fichiers à appliquer, sans rien exécuter).

### 9.2 Écart mesuré : sandbox = sur-ensemble exact de la prod

| Inventaire | Mesure |
|---|---|
| Tables prod (MCP lecture seule) | 25 |
| Tables sandbox (avant intervention) | 32 = **25 exactes + 7 cosmétiques** |
| Tables sandbox (après intervention) | **33** (+ `saspay_checkout_sessions`) |

Les 3 des 5 migrations additives étaient **déjà présentes** en état cible (effets
constatés) ; les 2 autres ont été appliquées pendant cette session.

### 9.3 Les 5 migrations additives — preuve d'exécution (chaque `EXIT=0`)

| Migration | Résultat | Critères vérifiés |
|---|---|---|
| `20261206100000_saspay_checkout_sessions` | appliquée | **12/12** : table, RLS on, FK→`payments`, 10 colonnes, PK/unique/check, 3 index nommés (sur 7), `service_role` accessible, **accès public révoqué**, **0 policy** |
| `20261212120000_cosmetic_catalog` | réappliquée (idempotente) | 7 tables + RLS 7/7 + 3 colonnes `products` (`brand_id`, `compare_at_price`, `ingredients`) |
| `20261213120000_product_featured_flag` | réappliquée | `products.featured` présente |
| `20261215120000_harden_rpc_privileges` | réappliquée | **no-op tracé** : état cible déjà atteint — `anon_exec=0/4`, `svc_exec=4/4` |
| `20261216120000_fix_claim_pending_whatsapp_notifications` | **fautif → corrigé → réappliqué** | voir §9.4 |

État final : 33 tables, RLS 7/7 sur les tables cosmétiques, `whatsapp_broken_count=0`,
`rpc_anon_exec_count=0`.

### 9.4 Bug **0A000** attrapé par le dry-run — migration réécrite (P1)

Le dry-run sandbox a révélé que la première version de `20261216120000` **échouait à
l'exécution** (et pas seulement en théorie) :

- Défaut d'origine (42803) : `update … returning jsonb_agg(…)` — agrégat interdit dans
  `RETURNING`. Corrigé par la migration.
- Défaut du correctif (**0A000**) : le CTE `update` était emballé dans une expression
  `coalesce((with …), '[]')` → *« WITH clause containing a data-modifying statement must
  be at the top level »*. `CREATE OR REPLACE` ne valide que la syntaxe : l'erreur n'apparaît
  qu'à l'appel (`select claim_pending_whatsapp_notifications(1)` → **0A000**, EXIT=1).
  **`db lint` le signalait aussi (EXIT=1 avant correction).**
- **Correction** : corps réécrit avec le CTE au niveau supérieur
  (`with claimed as (update …) select jsonb_agg(…) into v_rows from claimed;`), aligné
  sur le corps **observé en production** (lecture de `pg_proc.prosrc` en lecture seule :
  la prod a déjà le bon corps — fix manuel non tracé). La migration rend le dépôt local
  capable de reproduire cet état sur une base neuve et ferme la dérive (§3.4).
- **Preuves après correction** :
  - réapplication : `EXIT=0` ;
  - `select public.claim_pending_whatsapp_notifications(1)` → **`[]`, EXIT=0** ;
  - marqueurs sandbox = prod : `into_pattern=true`, `nested_cte_expr=false`,
    `old_42803_marker=false`, `security_definer=true`, `search_path_set=true`,
    `anon_exec=false`, `svc_exec=true` ;
  - `supabase db lint --linked --fail-on error` → **EXIT=0** (seules des *warnings*
    préexistants « unused variable » sur `create_order`, pas des erreurs) ;
  - miroir `supabase/sandbox-project/` resynchronisé octet à octet (`ecarts=0`).
- `migration-guard.test.ts` ne porte que sur un fichier Phase 2 : la réécriture ne
  touche pas à la garde (vérifié avant).

### 9.5 Vérifications nommées par le runbook §3 — exécutées sur sandbox

**a) Rôles / policies** (lecture `pg_policies` + `has_table_privilege`) :

- `product_reviews_public_read` → `status = 'approved'` ✓
- `product_reviews_author_insert` → `with_check: customer_id = auth.uid() AND status = 'pending'` ✓
- `product_reviews_owner_read` (admin, auteur, vendeur du produit) ✓
- Matrice : `saspay_checkout_sessions` → **`anon=false` sur tout** (aucun accès public) ;
  les 7 tables cosmétiques ont `anon` en SELECT/INSERT/UPDATE/DELETE **avec RLS actif** =
  effet nul (constat §5.3, réserve connue, `REVOKE` = écriture prod → hors périmètre).

**b) Test RLS vivant** (rôle `authenticated` + JWT claims dans une transaction, nettoyage
complet) :

```
A_divergent=REFUSE(42501)                          ✓ customer_id ≠ auth.uid() refusé
B_uid_pending=INSERE(lignes=1,is_verified=false)   ✓ insertion légitime acceptée
C_uid_approved=REFUSE(42501)                       ✓ statut 'approved' forcé refusé
lignes_test_restantes=0, total_reviews=1           ✓ état initial restauré
```

**c) Trigger avis « achat vérifié »** (`set_review_verified_purchase()`, corps lu en
production) — les deux branches prouvées :

```
D_commande_livree(delivered)      → INSERE(is_verified=true)    ✓
E_commande_pending(pending_payment) → INSERE(is_verified=false) ✓
total_orders=0, total_reviews=1, items_restants=0               ✓ nettoyage
```

> **Écart documenté** : le trigger pose `true` pour toute commande
> `NOT IN ('cancelled','failed','pending_payment')` (donc aussi `confirmed`,
> `vendor_processing`…), alors que `PRODUCTION_MIGRATION_PLAN.md` évoque la « commande
> livrée ». Constat de lecture, non corrigé (modification de trigger = migration).
> Comportement mesuré conforme à la définition SQL réelle.

### 9.6 Portes 🔒 restantes

- **Étape 4** (migrations vers `hmjvjepmnvtoabddsxeu`) : **non autorisée** — exige une
  autorisation écrite nouvelle + `supabase link` (mot de passe DB, secret affiché interdit).
- **Étape 6** (Vercel) : non autorisée.
- Étapes 1, 5, 7, 8 : humaines (sauvegarde, secrets, DNS, paiement live).

> **Mise à jour du soir (2026-12-16) :** étapes 1, 4 et 6 autorisées puis exécutées —
> voir §10.

---

## 10. Étapes 1, 4 et 6 exécutées (2026-12-16, autorisation explicite du propriétaire)

### 10.1 Étape 1 — backup : dérogation motivée + dump manuel restauré

**Constat** : le projet `hmjvjepmnvtoabddsxeu` est sur le **plan Free**, qui n'inclut
aucun backup managé (message dashboard : *« Free Plan does not include project backups »*
— `Scheduled backups` et `Point in time` sont Pro). L'étape 1 du runbook (« backup vérifié
+ restauration testée ») est donc **impossible en l'état**.

**Décision du propriétaire** (question posée, réponse reçue) : **dump manuel + test de
restauration** plutôt que l'upgrade Pro ou une dérogation pure.

Exécution :

1. `supabase db dump --linked` → `backups/prod_dump_20261216.sql` (structure,
   **25 tables**, 159 Ko, `EXIT=0`) ;
2. `supabase db dump --linked --data-only` → `backups/prod_dump_20261216_data.sql`
   (**21 INSERT**, 1 019 lignes, 210 Ko, `EXIT=0`) ;
3. **Test de restauration** sur le sandbox, dans un schéma dédié `backup_test`
   (zéro impact sur les données existantes) : transformation `"public".` →
   `"backup_test".` (1re tentative corrigée : le remplacement avait aussi touché la
   **colonne** `public` de `storage.buckets` — `42703`, isolé et corrigé en ne
   remplaçant que le qualificateur suivi d'un point) ;
4. restauration structure + données : **`EXIT=0`** ;
5. **Compteurs comparés — identiques** :

| Table | Prod (MCP lecture seule) | Restauré `backup_test` |
|---|---|---|
| `products` | 14 | **14** |
| `orders` | 55 | **55** |
| `payments` | 55 | **55** |
| `profiles` | 4 | **4** |
| `order_items` | 56 | **56** |
| `categories` | 10 | **10** |

**Hygiène** : mot de passe DB transmis en variable (jamais imprimé — sorties masquées),
fichier `.env.db-pw` **supprimé après usage**, `/backups/` ajouté au `.gitignore`
(dumps sensibles, jamais committés). Réserves : le plan Free n'a toujours **aucun backup
automatique** — à revoir avant toute opération à risque (recommandation : upgrade Pro
ou dump manuel daté avant chaque migration).

### 10.2 Étape 4 — application des 5 migrations en production

Autorisation reçue. Exécution (2026-12-16) :

1. `supabase link --project-ref hmjvjepmnvtoabddsxeu` → `EXIT=0` ;
2. `supabase migration list` → **47 appliquées, 5 en attente** (aucune orpheline,
   ordre conforme) ;
3. `supabase db push --dry-run` → `EXIT=0`, les 5 fichiers dans l'ordre figé ;
4. **`supabase db push` → `EXIT=0`** — 5/5 appliquées :
   `20261206100000_saspay_checkout_sessions`, `20261212120000_cosmetic_catalog`,
   `20261213120000_product_featured_flag`, `20261215120000_harden_rpc_privileges`,
   `20261216120000_fix_claim_pending_whatsapp_notifications`.

**Vérifications post-application :**

| Contrôle | Résultat |
|---|---|
| `migration list` post-push | **52/52, 0 en attente** ✓ |
| `supabase db lint --linked --fail-on error` | **EXIT=0** (warnings préexistantes `create_order` seulement) ✓ |
| Structurelle (10 critères) | `tables_cibles=8`, `colonnes_products=4`, `rls_on=8/8`, `policies_reviews=5`, `trigger_reviews=2`, `fn_whatsapp=1`, `fn_anon_exec=false`, `fn_svc_exec=true`, `saspay_anon_sel=false`, `saspay_anon_ins=false` ✓ |
| Recette vivante RLS | `A_divergent=REFUSE(42501)`, `C_approved=REFUSE(42501)`, `B_legitime=INSERE(is_verified=false)` ✓ |
| Nettoyage | `reviews_avant=0`, `reviews_apres=0` — **zéro trace** ✓ |
| Trigger « achat vérifié » | `D_achat=SKIP` — **raison de données** : 54 commandes `pending_payment` (exclues par le trigger) + 1 `confirmed` avec `customer_id = NULL`. Branche `true` prouvée sur sandbox (`delivered→true`, `pending_payment→false`), structure prod identique (même trigger, même table). |

> Écart connu conservé (§9.5) : le trigger pose `true` pour tout statut hors
> `cancelled/failed/pending_payment`, pas seulement `delivered`.

### 10.3 Étape 6 — déploiement Vercel Production

Stratégie choisie par le propriétaire : `vercel deploy --prod` depuis
`redesign/beauty-store` (et non merge git). Prérequis vérifiés : CLI authentifiée
(`djef27`), projet lié (`prj_OaAMFlwmx2PDZJnaGWxKZ4IAXNTP`), 34 variables Production
présentes (§5 checklist : **aucun requis manquant, aucune variable sandbox interdite**).

**Résultat :** build **`● Ready`** (target `production`) — déploiement
`dpl_7wbu6hEupSJsDLPABcsuAkYNynx4`, URL
`https://ecommerce-boutique-59qjomz7r-atemi1.vercel.app`, aliases de production
`ecommerce-boutique-atemi1.vercel.app` / `ecommerce-boutique-pi.vercel.app`.

### 10.4 Étape 9 — vérifications post-déploiement (premier passage)

**Réussi :** `/` (200), `/products` (200), `/cart` (200), `/login` (200),
`/sitemap.xml` (200, 18 URLs), `/robots.txt` (200), `/api/geography/countries`
(200). `/api/products/stock` → 405 sur GET = normal (route POST-only).

**Défauts constatés et corrigés (autorisation du propriétaire, 2026-12-16) :**

1. **`NEXT_PUBLIC_APP_URL` en Production = `https://atemi-preview.vercel.app`** →
   le sitemap, les canonical et les OpenGraph de la production pointaient vers la
   preview. Corrigé vers `https://ecommerce-boutique-atemi1.vercel.app` (alias
   production actuel ; bascule sur `atemistore.com` à l'étape 7 DNS).
2. **`PAYMENT_PROVIDER` en Production invalide** → `/api/payment/methods?country=BJ`
   renvoyait **404 « Pays non supporté »** (`getPaymentMethods` retourne `null`
   quand le provider n'est ni `kkiapay`/`fedapay`/`saspay`, ni `mock` hors prod).
   Corrigé vers **`saspay`** (défaut documenté — `ENV_CHECKLIST.md`,
   `PAYMENT_ACTIVATION_CHECKLIST.md`), clés live toujours à l'étape 8.

> **Leçon (masquage) :** `vercel env pull` affiche `"[*********]"` pour les
> variables de type **Secret** (preuve : la Preview, dont la valeur réelle
> `kkiapay` fonctionne, sort masquée en pull). La valeur d'origine de
> `PAYMENT_PROVIDER` n'a donc **jamais été lue** — seul son *effet* était observable
> (404 = provider invalide ou `mock` en production). Aucune valeur secrète n'a été
> affichée à aucun moment.

**Autre constat (données, décision humaine) :** le catalogue de production ne
contient que **14 produits de test** (slugs de brouillon type `scscsxcscss`,
`eefefe`… ; 10 `active`, 4 `inactive`/`draft`) et **aucun produit réel** — d'où
« Produit non trouvé » sur les fiches réelles (elles vivent au sandbox). Le sitemap
publie donc des URL de produits de test. À corriger avant ouverture : importer le
vrai catalogue + purger les tests.

**Résultat du re-déploiement (après correction des 2 variables) — `dpl_2AHa2pxrc3kcFcwtMMGy6ScUG2w4`, statut `Ready` :**

| Contrôle | Avant | Après |
|---|---|---|
| `/sitemap.xml` | 18 URLs, **18 sur `atemi-preview`** | 18 URLs, **18 sur `ecommerce-boutique-atemi1`, 0 preview** ✓ |
| `/api/payment/methods?country=BJ` | **404** « Pays non supporté » | **200** `{"provider":"saspay", ... "Paiement via SasPay"}` ✓ |
| `/` et `/products` | 200 | **200** ✓ |
| Build | `● Ready` (1er déploiement) | **`Ready`** (2e) ✓ |

> Le 2e déploiement était **obligatoire** : `NEXT_PUBLIC_APP_URL` est inliné au
> build (`NEXT_PUBLIC_*`), alors que `PAYMENT_PROVIDER` agit à l'exécution.

### 10.5 Étape 9 (suite) — analyse des logs + 3 correctifs de code

**Logs Vercel (`vercel logs --environment production --level error --since 24h -j`) :**
2 entrées `error` seulement, toutes deux un `ExperimentalWarning` Node
(`localStorage is not available`) émis par l'edge-middleware sur des requêtes
**200** — bruit, aucun 5xx. (`/api/products/stock` → 405 sur GET = route
POST-only, normal.)

**Logs Supabase (ClickHouse `query_logs`, 12 h, prod) :** 4 classes d'erreurs
d'application, **toutes apparues à 20:55, juste après le 1er déploiement** de
`redesign/beauty-store` en production (premier contact code ↔ base prod) :

| Erreur | Fréq. | Cause racine | Correctif |
|---|---|---|---|
| `42703 column vendors.is_active does not exist` | 5 | `StorySection.tsx` filtrait une colonne **inexistante partout** (sandbox aussi : `vendors_is_active=0`) — le compteur « vendeurs actifs » disparaissait silencieusement | **code** : `.eq('status', 'active')` (les 3 vendors prod sont `active`) |
| `22P02 invalid input syntax for type uuid: "null"` | 4 | `products/[slug]` : `String(product.category_id)` → `'null'` sur les **5 produits sans catégorie** | **code** : `product.category_id ?? ''` (garde `if (!categoryId)` existante) |
| `42501 permission denied for table order_items` | 5 | `getBestSellers` lisait `order_items` avec le client **public** — le `GRANT SELECT` existe au **sandbox** mais **jamais migré en prod** (seule dérive constatée) | **code** : client `createAdminSupabaseClient()` (service-role, serveur seul, clé jamais exposée) |
| `406 PGRST116` sur `vendors?...&id=eq.<uuid>` (`.single()` → 0 ligne) | 18 | RLS `vendors` : policies **identiques** sandbox/prod (`vendors_admin_all` + `vendors_own_read`) — **aucune policy de lecture publique** → nom/ville de vendeur `null` sur les pages publiques **de partout** | **écart connu** (comportement identique en Preview) — l'aligner demanderait une migration RLS à autoriser séparément |

**Comparaison de schéma sandbox ↔ prod** (`supabase db query --linked
--project-ref ktulbezgvsefmfsmqvdx` — lien local intact) : 33 tables = 33,
80 policies = 80, `vendors` sans `is_active` des deux côtés, mêmes policies
vendors ; **seul écart : `has_table_privilege(anon|authenticated, order_items,
SELECT)` = `true` (sandbox) / `false` (prod)**. Aucune migration n'est donc
nécessaire pour ces 3 correctifs — ils sont 100 % code.

**Suite de vérification (exécutée, marqueur `CHAIN_OK_MARKER`) :** typecheck,
lint, **Jest 141/141 + 861/861 ×3**, build `Compiled successfully`, `npm audit
--omit=dev` → `found 0 vulnerabilities`. Commit `29f4766`.

**Redéploiement + re-balayage :** `dpl_4K5AGpbGKkiMuyq1ZPKH4WEMTRUk` Ready ;
trafic `/`×2, `/products`, `/products/bgbgbgb`, `/sitemap.xml` → tous **200** ;
logs Supabase 10 min → **0 erreur** ; logs Vercel 15 min → **aucune** ;
disparition prouvée : `status=eq.active` → 200, plus aucun `eq.null`.

### 10.6 Étape 9 (suite) — clé `service_role` invalide (401) + checkout local + noms démo (2026-12-17)

**(a) 401 `UNAUTHORIZED_INVALID_API_KEY` en production — corrigé.**
`SUPABASE_SERVICE_ROLE_KEY` dans Vercel Production était invalide (tests HTTP
seuls codes affichés) : valeur Vercel → **401**, clé legacy `service_role` du
projet prod (JWT, len 219, récupérée via `supabase projects api-keys
--project-ref hmjvjepmnvtoabddsxeu`) → **200** sur `/rest/v1/products` **et**
sur `/order_items` (requête exacte `getBestSellers`) ; clé sandbox → 401 sur
prod. Correction **approuvée par question** le 17/12 (« Appliquer la clé
legacy maintenant ») : `vercel env add SUPABASE_SERVICE_ROLE_KEY production
--value <jwt> --force --sensitive` → `✓ Overrode … Type Secret`, EXIT=0 ;
redéploiements `dpl_6fxmd5ijGR8g5ZtWSGE5t8b8ZLNv` puis
`dpl_HQA2Xpy3V6Meuo87LPh9CuxGitJJ` Ready. **Preuve :** logs edge après
trafic — `order_items` → **200** (était 401), `vendors` → 200 (fix C + clé),
**19/19 requêtes en 200** sur 6 min, **0 `UNAUTHORIZED` en 30 min**.
Rotation vers `sb_secret_` = tâche humaine restante (l'API masque la valeur
secret : 26 × U+00B7, non récupérable automatiquement). Fichier temporaire
`apikeys_prod.json` **supprimé** après usage.

**(b) 404 « réponse serveur non JSON » sur le checkout local — corrigé.**
Routes bien présentes et exportées, mais le `.next` du serveur `npm run dev`
(09:09) avait été **corrompu par un `next build` concurrent** (09:15) — piège
documenté par `scripts/dev-guard.mjs`. Correctif : kill du dev, suppression
complète de `.next`, redémarrage propre. **Preuve (5 endpoints) :**
`/api/geography/countries` → **200 JSON** (était 404 HTML),
`/api/geography/regions?country=BJ` → **200**,
`/api/payment/methods?country=BJ` → **200**,
`POST /api/cart/quote` → **400** (route vivante, valide un corps vide),
`POST /api/products/stock` → **400** (POST-only, corps vide invalide).
Log serveur : `GET … 200` ×4, `POST … 400` ×2, aucune 404.

**(c) Noms démo retirés des deux bases (choix utilisateur : « Nettoyer les
deux bases »).**
- **Sandbox** (base de `localhost:3000`) : 3 produits `DEMO - …` renommés en
  noms propres (`Perruque lisse 40 cm`, `Rouge à lèvres`, `Crème visage`,
  slugs alignés, accents rétablis), 2 marques `DEMO — Maison Alpha / Studio
  Beta` → `Maison Alpha / Studio Beta`, 1 vendeur `DEMO — Vendeur local` →
  `Vendeur local`, 3 catégories orphelines `demo-*` supprimées (DELETE 200).
  **Preuve :** `GET /products` local → **0 occurrence `DEMO`**, 0 slug
  `demo-*`.
- **Production** : les 14 produits de test (gibbiger : `bgbgbgb`, `eefefe`,
  `scscsxcscss`…) en soft-delete (`deleted_at = now()`, `status='inactive'`,
  convention appliquée par l'app) via `supabase db query --linked` EXIT=0.
  **Preuves :** `visibles = 0` (14/14 en corbeille), `/products` → 200,
  **sitemap = 8 URLs statiques, 0 URL de test** (était 18 avec 3 URLs test),
  `/` → 200. L'import du vrai catalogue reste à faire (tâche humaine).

*Recette navigateur + mesures CLS/LCP/INP : toujours bloquées (skill
`browser` retiré du catalogue).*

