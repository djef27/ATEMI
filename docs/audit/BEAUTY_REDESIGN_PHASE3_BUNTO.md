# Phase 3 §3.7 — BUNTO° : mesures rendues (2026-12-13)

**Limite préalable (honnête) :** la checklist de 53 lignes du comptage Phase 2 (34 PASS / 11 PARTIAL / 0 FAIL / 8 UNVERIFIABLE = 74,5 % pondéré) **n'est persistée dans aucun fichier retrouvé** (`C:/dev/bunto-hero/FINAL_STATUS.md`, `completion.txt`, `deliverables_summary.txt` contiennent d'anciennes checklists d'acceptation, pas les 53 lignes). Il est donc impossible de re-juger nominativement les 8 lignes UNVERIFIABLE d'origine. À la place, ce chantier produit des **mesures rendues fraîches** (Playwright/Chromium, `getBoundingClientRect` + `getComputedStyle` + captures `phase3-bunto-*.png`) sur les items d'acceptation mesurables de `C:/dev/bunto-hero/index.html`, desktop 1440×900 et phone 390×844. Aucun nouveau pourcentage global sur 53 lignes n'est affirmé.

## Mesures rendues (script `phase3-bunto-measure.js`, JSON archivé en temp de session)

| # | Item mesuré | Desktop | Phone | Verdict |
|---|---|---|---|---|
| 1 | Nombre de pièces sur l'anneau | 6 | 6 | PASS (spec : 6) |
| 2 | Débordement horizontal | non | non | PASS |
| 3 | Mot ghost « TINY » (font-size calculée) | 295 px (= `calc(295*var(--u))`, u=1) | 191,75 px (u mis à l'échelle viewport) | PASS |
| 4 | Taille pièce (`510*var(--u)` desktop) | 510×510 px | 260×260 px (400u × 0,65 — cohérent avec la règle phone) | PASS |
| 5 | Rotation automatique (rects comparés à t0 / t+4,8 s) | rects changés, angles modifiés | rects changés, angles modifiés | PASS (tourne < 5 s, compatible 1 slot/4,2 s sans le prouver au dixième) |
| 6 | Inclinaison des pièces latérales | max \|9,0°\| observé (angles t0 : −9…+9°) | max \|8,9°\| | PASS (spec ~9°) |
| 7 | Vue produit : panneau visible + géométrie pièce choisie | panneau 400×222 visible ; pièce choisie scale ≈1,117 (matrice) | panneau 351×162 visible ; pièce choisie `translate(716px, 300px)` scale ≈0,849 | PASS (conforme aux valeurs Phase 2 vérifiées : 716/300/0,86 phone, 1,12 desktop) |
| 8 | Swatches : 4 teintes, clic → titre + sélection | 4 swatches ; « Peach Romper » → « Pink Romper », sélection = Pink | idem | PASS |
| 9 | Ajout au sac : compteur | 0 → 1 après vol (≈1,7 s) | 0 → 1 | PASS |
| 10 | Fermeture Échap | non concluant (`bodyClass` inchangée — l'état ouvert n'est pas porté par une classe body dans cette mesure) | non concluant | PARTIAL |
| 11 | Trajectoire Bézier du vol (950 ms) | capture mi-vol prise (`phase3-bunto-desktop-fly.png`), trajectoire non échantillonnée numériquement | capture mi-vol prise | PARTIAL |

**Synthèse sur l'ensemble mesuré ici : 9 PASS / 2 PARTIAL / 0 FAIL sur 11 items** — ensemble différent des 53 lignes Phase 2, donc **non comparable** au 74,5 % pondéré précédent, qui reste un comptage de code avec 8 lignes non vérifiées en rendu. Captures : `phase3-bunto-desktop-initial.png`, `-product.png`, `-fly.png`, et équivalents phone (temp de session). Aucune erreur JS page sur les deux viewports.
