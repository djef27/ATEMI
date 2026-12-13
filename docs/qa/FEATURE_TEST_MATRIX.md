# Matrice de tests fonctionnels — Phase 5 §4.4

**Date :** 2026-12-13 · **Méthode :** navigateur local Chromium (parcours rejoué Phase 5, 25/25 lignes du script) + suites Jest (139 fichiers) + parcours Preview Phases 3-4. Statuts : `PASS` = preuve rejouée citée · `PARTIEL` = preuve partielle ou méthode limitée · `NON TESTABLE` = donnée/compte/autorisation absente (raison dite). Aucune ligne `PASS` sans preuve.

## Navigation

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Header (liens, logo, recherche, compte, panier) | PASS | Navigateur local Phase 5 + Jest header | Parcours `nav-header-liens` OK ; suites `phase4-ux09/ux30` PASS |
| Méga-menu Boutique (desktop) | PASS | Navigateur local | `nav-mega-menu` panneau détecté |
| Menu mobile | PASS | Navigateur mobile local | `mobile-menu` liens présents après ouverture |
| Recherche header → résultats | PASS | Navigateur (catalogue `?q=`) | `catalogue-recherche-1terme` (3 cartes) |
| Footer (liens catégories/contact/légal) | PASS | Navigateur local | Pages `/cgv`, `/contact`, `/a-propos` 200 ; suites footer |
| Redirections (vendeur/admin non authentifié → login) | PASS | Navigateur local + Preview | URLs finales `/login?redirect=…` mesurées Phase 4/5 |
| Page 404 personnalisée | PASS | Navigateur local | Statut HTTP 404 mesuré, contenu brandé |
| Page 500 | NON TESTABLE | — | Aucun déclencheur d'erreur serveur sûr à provoquer en recette |

## Catalogue

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Grille produits | PASS | Navigateur | 12 cartes mesurées local/Preview |
| Tri (prix, nouveautés, meilleures ventes) | PASS | Navigateur + Jest | `catalogue-tri-prix` 200 + 12 cartes ; suites catalogue |
| Filtre catégorie (pills) | PASS | Navigateur (INP mobile Phase 5) | URL `?category=accessoires` appliquée |
| Filtre « En stock » | PARTIEL | Jest + inspection | Couvert par les suites catalogue ; non rejoué en navigateur Phase 5 |
| Facettes cosmétiques (`f_<code>`) | NON TESTABLE | — | Aucune donnée attribut en base démo (facettes masquées par design) |
| Pagination | PARTIEL | Navigateur | `?page=2` → 200, état vide cohérent (12 produits = 1 page) ; pas de 2ᵉ page réelle à paginer |
| État vide | PASS | Navigateur | `q=zzzznope12345` → texte d'état vide mesuré |
| Recherche multi-termes | PASS | Navigateur | `q=gghhdd+zzzzz` → résultats/fallback mesurés (3 cartes) |

## Fiche produit

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Galerie + vignettes | PASS | Navigateur | 2 vignettes mesurées ; suite gallery Jest |
| Zoom / lightbox | PARTIEL | Jest | Suite composant galerie ; ouverture lightbox non rejouée navigateur Phase 5 |
| Variantes (sélection, prix/stock) | NON TESTABLE | DOM | 0 élément variante dans le DOM (mesuré desktop+mobile Phase 5) — aucune variante en base démo ; seed non appliqué (base partagée) |
| Stock (badge, rupture) | PASS | Navigateur + Jest | « En stock (16 disponibles) » mesuré sur capture fiche |
| Prix barré / promotion | NON TESTABLE | DOM | Aucun `compare_at_price` en base démo ; section correctement masquée |
| Ajout au panier (+ badge) | PASS | Navigateur | Badge « Panier (1 article) » mesuré |
| CTA sticky mobile | PASS | Navigateur mobile | Bouton d'ajout présent dans le conteneur sticky (mesuré en position) |
| Réassurance (prix total, livraison) | PASS | Navigateur | Textes mesurés sur fiche (« payable en totalité », frais selon destination) |
| Produits similaires | PASS | Jest + navigateur | Suite `phase4-ux42-similar-products` PASS ; section en fiche |

## Panier

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Tiroir : ouverture (bouton panier) | PASS | Navigateur local + Preview (2 moteurs) | Dialog visible mesuré Phases 3-5 |
| Tiroir : Échap + retour focus | PASS | Navigateur | `fermeEchap=true`, focus revenu sur le bouton panier (Preview-2) |
| Tiroir : quantités +/− | PASS | Navigateur | Quantité 1→2, ligne « 60 000 FCFA » mesurée |
| Tiroir : suppression d'article | PARTIEL | Jest | Suites panier (cart-states) PASS ; clic « Retirer » non rejoué Phase 5 |
| Tiroir : sous-total | PASS | Navigateur | « Sous-total produits 60 000 FCFA » mesuré |
| Page panier | PASS | Navigateur | `/cart` 200 avec totaux mesurés |

## Checkout

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Validation des champs (vide) | PARTIEL | Navigateur + Jest | Navigateur : soumission à vide (focus resté sur BODY dans le rejeu Phase 5) ; Jest : suite checkout 8/8 avec retour focus au 1er champ (Phase 2, toujours verte) → écart navigateur à investiguer, d'où PARTIEL |
| Frais et délais (devis serveur) | PARTIEL | Jest + inspection | Devis `/api/cart/quote` couvert par suites ; géographie complète non rejouée de bout en bout Phase 5 |
| Choix du paiement (mock) | PARTIEL | Jest | Suites paiement/initiation PASS ; parcours navigateur complet jusqu'au paiement non rejoué sans commande créée |
| Confirmation de commande | NON TESTABLE | — | Exige une commande réelle payée (sandbox marchand absent) |

## Comptes

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Inscription (page + validation) | PARTIEL | Navigateur | Page 200 chargée ; création de compte réelle non testée (pas de compte jetable fourni) |
| Connexion (validation) | PARTIEL | Navigateur | Formulaire présent, soumission à vide essayée (message non capté par regex Phase 5) ; identifiants valides non testés |
| Mot de passe oublié | PARTIEL | Navigateur | Page + formulaire présents ; envoi réel non testé (e-mail interdit) |
| Profil / mes commandes / suivi | NON TESTABLE | — | Exigent une session authentifiée |
| Favoris | NON TESTABLE (absent) | Grep | Aucun code favori/wishlist dans `src/components` (grep Phase 5 : 0 occurrence) — fonctionnalité inexistante, rien à tester |

## Vendeur et admin

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Accès non authentifié → login | PASS | Navigateur local + Preview | Redirections mesurées `/vendor/produits`, `/admin/produits` |
| Produits (création/édition, marque/prix barré/ingrédients) | PARTIEL | Jest + inspection code | Formulaires présents (Phase 3 §3.3) ; création réelle non testée (session + écriture base) |
| Variantes (création via UI) | PARTIEL | Jest + inspection | `VariantManager` monté vendeur/admin, routes API testées ; création réelle non testée (session) |
| Commandes / stocks / vendeurs / statistiques / paramètres | PARTIEL | Jest | Suites admin/vendor PASS dans la suite complète ; parcours authentifiés non rejoués Phase 5 |
| Permissions par rôle (RLS) | PARTIEL | Jest + revue migrations | Suites sécurité (37 fichiers) PASS ; revue RLS production dans `GO_LIVE_RUNBOOK.md` |

## Transverses

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Accessibilité clavier (Échap, focus trap tiroirs, focus-visible) | PASS | Navigateur + Jest a11y | Tiroir : focus initial « Fermer le panier », Échap, retour focus mesurés ; suites a11y PASS |
| Reduced motion | PASS | Navigateur émulé + Jest | `prefers-reduced-motion` mesuré (durées ~0) Chromium+WebKit Phase 3/4 ; suite `reduced-motion.test` |
| Responsive (mobile/tablette/desktop) | PASS | Navigateur | Viewports 412×915 et 1280×800 sur tous les parcours ; tablette non rejouée dédiée (mêmes breakpoints que desktop/mobile) |
| Erreurs console (dont hydratation) | PASS | Navigateur + Jest | 0 erreur sur les parcours ; gardes d'hydratation automatisées (header/footer) |
| Images (cassées, ratios) | PASS | Navigateur | 0 image cassée sur les écrans finaux des parcours ; ratios réservés vérifiés Phase 4 |
| Performance (CLS/LCP/INP) | PASS (mesuré) | Playwright/CDP | CLS 0,008 ; LCP §4.1 du rapport ; INP médianes < 200 ms (variante/filtre : voir §4.2) |

## Synthèse

- **PASS :** navigation, catalogue (hors facettes), fiche (hors variantes/promo), panier, transverses.
- **PARTIEL :** checkout (focus navigateur à investiguer), connexion/inscription/mot de passe, actions authentifiées vendeur/admin, suppression panier (Jest seule), zoom lightbox, pagination réelle.
- **NON TESTABLE :** variantes, prix barré, avis, confirmation de commande, favoris (absent), page 500, paiement réel, e-mail réel — chacun pour une raison dite (donnée, compte ou autorisation absente), jamais présenté comme vérifié.
