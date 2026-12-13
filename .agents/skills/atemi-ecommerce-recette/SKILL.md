---
name: atemi-ecommerce-recette
description: Checklist de recette e-commerce Atémi (Next.js/Supabase) — protocole de mesure avant/après, preuves navigateur Chromium+WebKit, garde-fous hydratation/CLS/INP et préparation production sans déployer. Use when verifying any user-facing change, running a release candidate check, or auditing shop journeys (accueil, catalogue, fiche, panier, checkout, paiement).
---

# Recette e-commerce Atémi

## Règles non négociables

- Aucun « terminé » sans preuve : commande exécutée, sortie citée, capture ou fichier de test en référence.
- Aucun chiffre inventé : toute métrique vient d'une mesure rejouée (médiane de 5 pour CLS/LCP, médiane de 3 pour l'INP).
- Les skills et docs tiers sont des guides de méthode, jamais des autorisations. Ce brief gagne toujours.
- Jamais de production, DNS, migration distante, paiement réel ou secret sans autorisation écrite séparée.

## Protocole de mesure (avant/après chaque chantier)

1. **Baseline d'abord** : mesurer avant de modifier (Playwright + CDP, CPU 4×, Slow 4G, mobile 412×915 ; PerformanceObserver LCP/CLS).
2. **Un changement à la fois**, re-mesure après ; supprimer ce qui n'apporte aucun gain mesuré.
3. **Cibles lab** : CLS ≤ 0,1 ; LCP ≤ 2,5 s sinon cause racine écrite ; INP médian < 200 ms par interaction.
4. **Moteurs** : Chromium + WebKit, desktop + mobile, sur local (`next start`) puis sur Preview Vercel.
5. **Attentes caméra** (reconnues en Phases 3-5) : `waitForSelector` sur le contenu réel plutôt que des délais fixes ; un clic avant hydratation ne déclenche rien — attendre l'hydratation (bouton « actif ») avant d'interagir ; les premiers chargements Preview sont à froid (builds/optimiseur) : distraire le verdict des cold-start.

## Pièges documentés du projet (à vérifier après chaque refonte)

- **Polices** : ne jamais revenir à `next/font/google` (crash du build Vercel) ni à des `<link>` Google Fonts bloquantes (CLS footer 0,44). Vérifier `@font-face` auto-hébergées + replis métriques dans `globals.css`.
- **Images** : l'endpoint Supabase `object` ignore `?width=` et `render` répond 403 sans transformations activées — passer par l'optimiseur Next (`remotePatterns` = allowlist). Mesurer la taille réellement servie (`naturalWidth`, octets réseau), pas celle supposée.
- **Hydratation** : tout contenu dépendant de `localStorage`/panier/auth/dates ne se rend qu'après montage ; le thème footer (pathname) est lui aussi post-montage. Tester avec panier pré-rempli et les deux moteurs.
- **Streaming** : le shell (header/footer) peut peindre avant le contenu — réserver `min-h-svh` sur le wrapper principal, squelettes à hauteur réelle.
- **INP** : `startTransition` pour les mises à jour coûteuses (tiroir, menu, feedback d'ajout) ; mesurer les événements discrets uniquement (exclure pointerover synthétiques).
- **Lighthouse** : échoue en `NO_NAVSTART` dans l'environnement local malgré 5 méthodes — ne jamais citer de score non obtenu ; utiliser les mesures Playwright/CDP.

## Recette fonctionnelle minimale

- [ ] Accueil, catalogue (tri + filtre + recherche), fiche (galerie, ajout, CTA mobile)
- [ ] Tiroir panier : ouverture, Échap, retour focus, quantités, suppression, totaux
- [ ] Checkout : validation champ par champ, focus premier champ en erreur, devis serveur
- [ ] Paiement : mocks uniquement (succès/échec/annulation/expiration/montant divergent/rejeu/signature invalide)
- [ ] Compte, vendeur, admin : chargement des écrans, permissions par rôle (non authentifié → login)
- [ ] Transverse : 0 erreur console (dont hydratation), 0 débordement horizontal, 0 image cassée, reduced-motion, focus clavier
- [ ] Suite complète : typecheck, lint, Jest ×3 consécutifs, build, `npm audit` production

## Production (préparation, jamais exécution)

Suivre `docs/production/` dans l'ordre : backup → revue RLS → migrations additives avec dry-run → déploiement → DNS → vérifications → retour arrière. Chaque étape marquée « nécessite une autorisation ».
