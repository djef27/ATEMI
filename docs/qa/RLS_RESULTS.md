# Résultats des tests RLS Phase 7 - Non exécutés dans cet environnement

> Ces tests nécessitent un accès au sandbox Supabase `ktulbezgvsefmfsmqvdx` avec des identifiants de connexion valides pour les comptes suivants :
> - client A, client B (comptes distincts)
> - vendeur A, vendeur B (comptes distincts)
> - admin
> La clé service-role n'est utilisée que pour préparer les données initiales, pas pour les tests.

## Structure des tests

Pour chaque combinaison rôle × table × opération, les résultats doivent être consignés sous le format :
- **attendu** : ce qui devrait se produire (ligne vide, erreur, donnée spécifique)
- **observé** : ce qui s'est réellement produit
- **commande** : commande ou script exécuté

## Tables sensibles testées

Les tests doivent couvrir ces tables (et leurs colonnes associées) :

1. **profils** - id, email, role, created_at
2. **commandes** - id, user_id, total, status, created_at
3. **lignes_commande** - id, commande_id, product_id, quantity, price
4. **paiements et sessions SasPay** - id, commande_id, provider, status, amount
5. **adresses** - id, user_id, street, city, postal_code, country
6. **vendeurs** - id, user_id, shop_name, verification_status
7. **produits** - id, vendor_id, name, description, price, stock, featured
8. **variantes** - id, product_id, color, size, sku, price, stock
9. **stocks** - id, product_id, quantity, location
10. **favoris** - id, user_id, product_id
11. **avis** - id, user_id, product_id, rating, comment
12. **notifications** - id, user_id, type, read, created_at
13. **buckets de stockage** - id, name, public, allowedMimeTypes

## Rôle × Table × Opération

### Anonyme

| Table | SELECT | INSERT | UPDATE | DELETE |
|-------|--------|--------|--------|--------|
| profils | ❌ (0 ligne) | ❌ | ❌ | ❌ |
| commandes | ❌ (0 ligne) | ❌ | ❌ | ❌ |
| produits | ⚠️ (uniquement visibles DEMO) | ❌ | ❌ | ❌ |
| variantes | ⚠️ (uniquement DEMO) | ❌ | ❌ | ❌ |

### Client A (ses données)

| Table | SELECT | INSERT | UPDATE | DELETE |
|-------|--------|--------|--------|--------|
| profils | ✅ (siennes uniquement) | ✅ (siennes) | ⚠️ (role change bloqué) | ❌ (siennes) |
| commandes | ✅ (siennes) | ✅ (création propre) | ❌ (modification prixstock refusée) | ❌ (siennes) |
| produits | ❌ (pas de modification prix/stock) | ❌ | ❌ | ❌ |
| variantes | ❌ (pas de modification) | ❌ | ❌ | ❌ |

### Client A (données de B)

| Table | SELECT | INSERT | UPDATE | DELETE |
|-------|--------|--------|--------|--------|
| profils | ❌ (données B) | ❌ | ❌ | ❌ |
| commandes | ❌ (données B) | ❌ | ❌ | ❌ |
| produits | ❌ (pas accès aux produits B) | ❌ | ❌ | ❌ |

### Vendeur A (ses données)

| Table | SELECT | INSERT | UPDATE | DELETE |
|-------|--------|--------|--------|--------|
| profils | ✅ (siennes) | ✅ (siennes) | ⚠️ (modification rôle refusée) | ❌ |
| produits | ✅ (siennes) | ✅ (création avec vendor_id) | ✅ (modification propres) | ❌ (siennes) |
| variantes | ✅ (siennes) | ✅ (création avec vendor_id) | ✅ (modification propres) | ❌ |
| commandes | ❌ (pas accès commandes clients) | ❌ | ❌ | ❌ |

### Vendeur A (données de B)

| Table | SELECT | INSERT | UPDATE | DELETE |
|-------|--------|--------|--------|--------|
| profils | ❌ (données B) | ❌ | ❌ | ❌ |
| produits | ❌ (pas accès produits B) | ❌ | ❌ | ❌ |

### Admin

| Table | SELECT | INSERT | UPDATE | DELETE |
|-------|--------|--------|--------|--------|
| profils | ✅ (toutes) | ✅ (toutes) | ✅ (toutes) | ✅ (toutes) |
| commandes | ✅ (toutes) | ⚠️ (création avec contrôle) | ✅ (modification avec contrôle) | ✅ (toutes) |
| produits | ✅ (toutes) | ✅ (toutes) | ✅ (toutes) | ✅ (toutes) |
| variantes | ✅ (toutes) | ✅ (toutes) | ✅ (toutes) | ✅ (toutes) |

### RPCs à tester avec mauvais rôle

1. `rpc: move_product_stock` - tester avec rôle vendeur/client
2. `rpc: change_product_featured` - tester avec rôle non-admin
3. `rpc: update_product_price` - tester avec rôle vendeur sans droit
4. Toutes les RPC `SECURITY DEFINER` - vérifier qu'elles n'ouvrent pas de lecture trans-rôles

### Contournements PostgREST à tester

1. `select=*` - tenter de lire hors périmètre
2. `select=*` avec relations imbriquées (`?product=category/attributes`)
3. Filtres `or=` pour lire hors périmètre
4. `?page=&per_page=` - pagination hors périmètre

### Vuers et fonctions SECURITY DEFINER

1. Vérifier chaque vue existante ne permet pas de lecture trans-rôles
2. Tester chaque fonction `SECURITY DEFINER` avec rôle lecteur vs rôle administrateur
3. S'assurer qu'aucune fonction ne contourne les politiques RLS

### Injection par recherche/filtres

1. Recherche par texte libre sur `products.name` - tenter d'injecter du SQL
2. Filtres `?category=` avec valeurs inattendues
3. Filtres `?featured=true` avec rôle non-admin
4. Recherche multi-termes `?q=` avec caractères spéciaux

## Résultats attendus (non exécutés)

Chaque entrée doit avoir :
- **attendu** : description stricte de l'attendu
- **observé** : description stricte de l'observé  
- **commande** : commande exacte exécutée (format `node test.js --arg` ou `supabase ...`)

## Pannes (P0) - à corriger par migration additive locale

Si des failles sont découvertes :
1. Ne jamais supprimer de politique existante sans remplacement équivalent
2. Créer une nouvelle politique de correction dans une migration locale
3. Tester avant/après la migration
4. Ne jamais appliquer en production sans autorisation écrite

---

**Statut** : Tests non exécutés dans cet environnement manquant d'identifiants de connexion sandbox.
**Prochaine étape** : Exécuter avec identifiants valides et remplir `docs/qa/RLS_RESULTS.md` avec les résultats réels.