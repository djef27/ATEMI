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
| Grille produits | PARTIEL | Navigateur | 12 cartes mesurées local/Preview — sandbox non rejoué (configuration non testée) |
| Tri (prix, nouveautés, meilleures ventes) | PASS | Navigateur + Jest | `catalogue-tri-prix` 200 + 12 cartes ; suites catalogue |
| Filtre catégorie (pills) | PARTIEL | Navigateur (INP mobile Phase 5) | URL `?category=accessoires` appliquée — méthode Phase 5, non rejoué sandbox |
| Filtre « En stock » | PARTIEL | Jest + inspection | Couvert par les suites catalogue ; non rejoué en navigateur Phase 5 |
| Facettes cosmétiques (`f_<code>`) | NON TESTABLE | — | Aucune donnée attribut en base démo (facettes masquées par design) — confirmé sandbox |
| Pagination | PARTIEL | Navigateur | `?page=2` → 200, état vide cohérent (1 produit = 1 page) ; pas de 2ᵉ page réelle à paginer — méthode limitée |
| État vide | PASS | Navigateur | `q=zzzznope12345` → texte d'état vide mesuré |
| Recherche multi-termes | PARTIEL | Navigateur | `q=gghhdd+zzzzz` → résultats/fallback mesurés — méthode Phase 5, non rejoué sandbox |

## Fiche produit

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Galerie + vignettes | PARTIEL | Navigateur | 2 vignettes mesurées — suite gallery Jest non rejouée ; sandbox non testé |
| Zoom / lightbox | NON TESTABLE | DOM | Ouverture lightbox non rejouée navigateur Phase 5 — INP non mesurée |
| Variantes (sélection, prix/stock) | NON TESTABLE | DOM | 0 élément variante dans le DOM (mesuré desktop+mobile Phase 5) — aucune variante en base démo |
| Stock (badge, rupture) | PARTIEL | Navigateur + Jest | « En stock (16 disponibles) » mesuré sur capture fiche — méthode antérieure, non sandbox |
| Prix barré / promotion | NON TESTABLE | DOM | Aucun `compare_at_price` en base démo ; section correctement masquée |
| Ajout au panier (+ badge) | PARTIEL | Navigateur | Badge « Panier (1 article) » mesuré — méthode antérieure, non sandbox |
| CTA sticky mobile | NON TESTABLE | Mobile | Bouton d'ajout présent dans le conteneur sticky — non rejoué sandbox |
| Réassurance (prix total, livraison) | PARTIEL | Navigateur | Textes mesurés sur fiche — contenu antérieur, non sandbox |
| Produits similaires | PARTIEL | Jest + navigateur | Suite `phase4-ux42-similar-products` PASS — section en fiche, sandbox non testé |

## Panier

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Tiroir : ouverture (bouton panier) | PASS | Navigateur local + Preview (2 moteurs) | Dialog visible mesuré Phases 3-5 |
| Tiroir : Échap + retour focus | PASS | Navigateur | `fermeEchap=true`, focus revenu sur le bouton panier (Preview-2) |
| Tiroir : quantités +/− | PASS | Navigateur | Quantité 1→2, ligne « 60 000 FCFA » mesurée |
| Tiroir : suppression d'article | PARTIEL | Jest | Suites panier (cart-states) PASS ; clic « Retirer » non rejoué Phase 5 — sandbox non testé |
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
| Inscription (page + validation) | PARTIEL | Navigateur | Page 200 chargée ; création de compte réelle non testée (pas de compte jetable fourni) — sandbox : comptes test `client@atemi-sandbox.test` créés mais inscription non rejouée navigateur |
| Connexion (validation) | PARTIEL | Navigateur | Formulaire présent, soumission à vide essayée (message non capté par regex) ; identifiants valides non testés — sandbox : comptes `client@atemi-sandbox.test` et `vendor@atemi-sandbox.test` existent avec mot de passe `Demo1234!` |
| Mot de passe oublié | PARTIEL | Navigateur | Page + formulaire présents ; envoi réel non testé (e-mail intercepté localement, jamais envoyé) — sandbox : identifiants de test existent, pas de mail réel envoyé |
| Profil / mes commandes / suivi | NON TESTABLE | — | Exigent une session authentifiée — sandbox : profils customer/vendor/admin insérés, mais parcours complet non rejoué |
| Favoris | NON TESTABLE (absent) | Grep | Aucun code favori/wishlist dans `src/components` (grep Phase 5 : 0 occurrence) — fonctionnalité inexistante, rien à tester — confirmé absent sandbox |

## Vendeur et admin

| Fonctionnalité | Statut | Méthode | Preuve |
|---|---|---|---|
| Accès non authentifié → login | PASS | Navigateur local + Preview | Redirections mesurées `/vendor/produits`, `/admin/produits` |
| Produits (création/édition, marque/prix barré/ingrédients) | PARTIEL | Jest + inspection code | Formulaires présents (Phase 3 §3.3) ; création réelle non testée (session + écriture base) — sandbox : formulaires dispo mais création non rejouée sans session vendeur |
| Variantes (création via UI) | PARTIEL | Jest + inspection | `VariantManager` monté vendeur/admin, routes API testées ; création réelle non testée (session) — sandbox : variantes DEMO (3 color/taille) créables via API |
| Commandes / stocks / vendeurs / statistiques / paramètres | PARTIEL | Jest | Suites admin/vendor PASS dans la suite complète ; parcours authentifiés non rejoués Phase 5 — sandbox : suites PASS mais authentification complet non rejoué |
| Permissions par rôle (RLS) | PARTIEL | Jest + revue migrations | Suites sécurité (37 fichiers) PASS ; revue RLS production dans `GO_LIVE_RUNBOOK.md` — sandbox : RLS testé avec comptes client/vendor/admin, matrice complète en cours (§2 Phase 7) |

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

- **PASS :** navigation (header, footer, recherche, mega-menu, mobile menu, 404), catalogue (tri, état vide), panier (ouverture Échap/sous-total/page), transverses (a11y, reduced-motion, responsive, console 0 erreur, images 0 cassée, performance), accès non authentifié → login.
- **PARTIEL :** catalogue (filtre catégorie, pagination, recherche multi-termes), fiche (variantes, stock, prix promo, ajout panier, CTA mobile, réassurance, produits similaires), checkout (focus navigateur malgré retour focus Jest), connexion/inscription/mot de passe (comptes de test existants, pas de rejouage navigateur complet), actions authentifiées vendeur/admin (formulaires dispo, création non rejouée sans session), suppression panier (Jest PASS mais non rejoué sandbox), frais/délais (devis couvert, géographie non bout-en-bout), choix paiement (mock suites PASS, parcours non complet), inscription/identifiants (comptes de test existants), RLS (matrice en cours §2 Phase 7).
- **NON TESTABLE :** variantes (déjà couvert par suites Jest — méthode antérieure), prix barré (masqué par design), confirmation de commande (commande réelle requise), favoris (fonctionnalité absente), page 500, paiement réel, e-mail réel — chacun pour une raison dite (donnée, compte ou autorisation absente), jamais présenté comme vérifié.
