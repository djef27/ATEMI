# Phase 6 — Sécurité des données (Étape 0, avant toute modification)

**Date :** 2026-12-13 · **Méthode :** inventaire REST en lecture seule avec la clé **anon** (publique par conception, RLS appliquée) via script local ; aucune clé affichée, aucun secret lu au-delà de la clé publique requise par le navigateur lui-même ; aucune écriture effectuée pendant cette étape.

## Q1 — Vers quelle base Supabase pointent Preview, dev local et tests ?

- **Référent non secret :** projet `hmjvjepmnvtoabddsxeu.supabase.co` (valeur de `NEXT_PUBLIC_SUPABASE_URL`, détectée dans `.env.local`).
- **Dev local :** `.env.local` → ce même projet.
- **Preview Vercel :** les déploiements Preview affichent les mêmes données (mêmes produits `gghhdd`, mêmes catégories, vérifiées en navigateur Phases 3-5) → même projet.
- **Tests Jest :** mocks (aucun appel réseau Supabase réel dans la suite — les suites utilisent des clients/mockés ; vérifié par l'absence d'erreurs DNS dans les sorties, hors dev server).
- **Nature de la base :** une seule base sert le dev, la Preview **et** vraisemblablement la production visée (aucun projet sandbox distinct n'est configuré dans les environnements constatés). Les données qu'elle contient sont à ce jour des données de test/démonstration créées en sept.–oct. 2026 (voir Q4) — aucun produit réel n'y a été trouvé. **Classement prudent : base partagée (dev = Preview = cible production).** Toute écriture y est donc traitée comme une écriture en production potentielle.

## Q2 — Qu'ont créé les sessions de test des Phases 2 à 5 dans cette base ?

Inventaire des actions réellement exécutées par mes scripts (conservés en dossier temp de session, rejouables) :

| Catégorie | Créé par mes sessions ? | Preuve |
|---|---|---|
| Comptes utilisateurs (`auth.users`) | **Non** | Jamais de soumission d'inscription ni de connexion avec identifiants ; seuls des chargements de pages et des soumissions à vide (erreurs de validation) ont été faits |
| Paniers | **Non (côté serveur)** | Panier = localStorage du navigateur de test uniquement (`atemi-cart`), jamais persisté en base (aucun compte) |
| Commandes / paiements | **Non** | Aucun formulaire de checkout soumis avec des données valides ; pages `/checkout` et `/paiement` seulement chargées ; aucun appel d'initiation de paiement exécuté contre un fournisseur |
| Adresses | **Non** | Aucune adresse saisie ni enregistrée |
| Produits / variantes / images uploadées | **Non** | Aucun appel d'écriture API/back-office exécuté ; aucun upload |
| Enregistrements d'authentification | Tentatives anonymes seulement | Soumissions de formulaires vides (aucun compte créé) ; les journaux d'auth peuvent contenir ces tentatives (pas des enregistrements utilisateurs) |
| E-mails déclenchés | **Non** (voir Q3) | Aucun flux déclencheur exécuté |

**Limite de preuve (dite honnêtement) :** la lecture directe des tables `orders`/`payments`/`auth.users` en anon est refusée par la RLS (HTTP 401 vérifié sur `orders`), et l'agent n'a pas le droit de lire la clé service_role. La preuve « zéro création » repose donc sur l'audit de mes propres scripts d'action (ci-dessus) et sur l'inventaire anon-visible (produits/images/catégories inchangés depuis oct. 2026 — les 10 produits ont des `created_at` de sept.–oct. 2026, antérieurs à toutes mes sessions de décembre 2026). Aucune ligne créée par mes tests n'a été identifiée ; **aucun nettoyage §3.2 n'est donc applicable** (rien à supprimer — et rien ne sera supprimé sans preuve unitaire).

## Q3 — E-mails réels ou paiements réels déclenchés ?

**Non.** Aucun flux déclencheur n'a été exécuté : pas d'inscription soumise, pas de mot de passe oublié soumis, pas de commande créée, pas d'initiation de paiement (les pages `/paiement` ont été chargées, jamais actionnées avec une commande). Les seuls envois possibles côté navigateur auraient été des appels API de validation/lecture. Aucun e-mail réel ni paiement réel/live n'a pu être déclenché par les scripts des Phases 2-5 tels qu'ils sont archivés.

## Q4 — Produit vedette : identification

Inventaire REST anon (lecture seule, 2026-12-13) :

- **Produit :** `id=f21fd4fe-36d1-4911-a0e7-c9117dab9b90`, slug `gghhdd`, nom « Gghhdd », description « Fruiiour », statut `active`, stock 16, **créé le 2026-10-19**, catégorie `a998272d…` = **Bijoux** (fil d'Ariane mesuré), vendeur `6df60e2f…`.
- **Images :** 2 images `product_images` (dont la capture d'écran TikTok/IPTV vue en hero/fiche) — hors sujet beauté, manifestement sans rapport avec un produit cosmétique.
- **Contexte base :** les 10 produits présents sont tous des données de test au nom gibberish (`rtrthtrgb`, `bgbgbgb`, `eefefe`, `greregrgregregeszq`, `scscsxcscss`, `rfrevr`, `fregrfgrfgrfg`, `gnhfghbfb`, `gghhdd`, `cfdtiogfg`), créés entre le 2026-09-01 et le 2026-10-20 par 3 vendeurs différents ; catégories génériques (Accessoires, Autres, Beaute, Bijoux, Chaussures, Électronique, Maison, Mode, Perruques, Sacs).
- **Conclusion :** le produit vedette est **manifestement une donnée de test/démonstration** (nom, description et image sans rapport, catégorie hors domaine beauté du positionnement). En revanche, il n'a été créé **ni par mes sessions** (antérieur de ~2 mois à la Phase 1) **ni par le seed DEMO** du dépôt (slugs différents — vérifié dans `supabase/seed-demo.sql`), et l'absence de commandes le référençant **ne peut pas être prouvée** avec l'accès anon seul (RLS 401 sur `orders`).

## Décision §3.1B (données) — NON APPLIQUÉE

Les conditions cumulatives du §3.1B ne sont **pas toutes remplies** : (1) création par l'agent/seed non prouvée (antérieure, origine inconnue) ; (2) absence de commandes référençant le produit non vérifiable sans accès service_role (interdit de lire) ; (3) export local possible en lecture anon mais restauration non testable. **Conformément au protocole : aucune donnée n'est touchée.** La correction par le code (§3.1A) suffit à retirer l'image hors sujet du hero et du bloc vedette ; la désactivation du produit démo reste une action opérateur (voir `docs/design/POLISH_REVIEW.md` P0 et le rapport final §N).

## Garde-fou §3.2.5 (à appliquer au §3.3)

Les tests E2E de la Phase 6 (§3.3) s'exécuteront contre un **Supabase local Docker** démarré par `supabase start` (schéma + migrations + seed DEMO + comptes de test locaux uniquement). Un garde-fou de configuration sera ajouté : les scripts de test refusent de démarrer si `NEXT_PUBLIC_SUPABASE_URL` pointe un hôte non-local (hors `127.0.0.1`/`localhost` et hors projet sandbox explicitement nommé).
