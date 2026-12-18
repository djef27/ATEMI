# Leçons capitalisées — Phases 1 à 4 (Phase 5 §2.4)

Issues des mesures et échecs documentés des phases précédentes. À relire avant toute refonte ou optimisation.

## Polices et CLS

- Le swap de polices web (`display=swap` sans repli ajusté) a coûté un CLS de 0,30–0,44 (shift déterministe du footer à ~4–5 s). Correctif validé : WOFF2 variables auto-hébergées + `@font-face` de repli à métriques ajustées (`size-adjust`, `ascent/descent/line-gap-override`) → CLS 0,008.
- `next/font/google` fait échouer le build Vercel dans cet environnement (`Cannot read properties of null` dans son loader, déploiement en erreur) alors qu'il fonctionne en local. Ne jamais réintroduire sans preuve de build sur Preview.
- Le streaming SSR peut peindre le shell (header/footer) avant le contenu : réserver `min-h-svh` sur le wrapper principal et des squelettes à hauteur réelle, sinon le footer visible est poussé (shift mesuré 0,29–0,33).

## Images et LCP

- Supabase Storage : l'endpoint `object/public` ignore `?width=` (payload identique, mesuré) ; l'endpoint `render/image` répond 403 sans transformations activées. Toujours vérifier la taille réellement servie (`naturalWidth`, octets réseau), jamais celle supposée.
- Avec un `loader: 'custom'`, l'endpoint `/_next/image` répond 404 dans cette version de Next : le redimensionnement passe par l'optimiseur par défaut + `remotePatterns` comme allowlist. Gain mesuré : image LCP 340 Ko → 33 Ko à 384 px.
- Le LCP mobile throttlé est souvent un texte (hero/intro), pas l'image (image sous le pli en 412×915) : identifier l'élément par entrées `largest-contentful-paint`, décomposer TTFB/découverte/téléchargement/rendu, et ne jamais laisser une animation d'entrée (`opacity: 0` + délai) sur l'élément LCP.
- Les cold starts (premier hit après déploiement, optimiseur froid, Supabase froid) faussent les mesures et les tests navigateur : réchauffer, attendre les sélecteurs réels (`waitForSelector`), et ne pas conclure sur un premier passage.

## Hydratation

- Le #418 de Preview venait d'une divergence **thème footer** (pathname serveur au prérendu vs client), pas du panier (zustand réhydrate après montage). Procédure qui a marché : diff HTML local vs Preview normalisé → nœud divergent → rendu déterministe jusqu'au montage + test d'hydratation automatisé (rendu serveur rejoué en hydratation avec état client différent).
- Tout contenu dépendant de `localStorage`, de l'auth ou du pathname ne doit se rendre qu'après montage si sa valeur serveur peut différer.

## INP

- `startTransition` sur les feedbacks coûteux (tiroir, menu, ajout panier) a divisé les médianes INP par 2 à 9 en mobile throttlé. Mesurer uniquement les événements discrets (`click`/`keydown`/`change`), jamais les `pointerover` synthétiques.
- Les premiers clics après chargement sont systématiquement plus lents (JIT, hydratation) : médiane de 3 échantillons, documenter les pics.

## Environnement de mesure

- Lighthouse CLI échoue en `NO_NAVSTART` dans cet environnement (5 méthodes tentées sur 2 phases) alors que Playwright pilote le même Chrome : ne jamais citer de score non obtenu ; les mesures Playwright/CDP font foi.
- Le serveur dev (`next dev`) est instable pour les mesures (compilations + DNS Supabase intermittents) : mesurer sur `next start` (build production).
- Shell Windows sans pipes Unix : utiliser des scripts JS écrits en fichiers pour les commandes longues ou quotées.

## Processus

- Une optimisation non mesurée est une régression potentielle : baseline → changement unique → re-mesure → garder ou retirer.
- Un déploiement Preview « READY » ne prouve rien : vérifier le contenu réel servi (un build en échec sert une page « Deployment has failed » en 200).
- Les tests qui passent en les modifiant exigent une réconciliation écrite (fichiers, comptes, justification) — Phase 5 §3.1 en est le modèle.
