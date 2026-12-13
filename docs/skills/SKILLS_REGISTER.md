# Skills — Registre de vétting et d'installation (Phase 5)

**Mécanisme natif de cet environnement :** chargement de skills au format `SKILL.md` (en-tête YAML `name` + `description`, dossier en kebab-case), découvertes dans les dossiers de skills de l'utilisateur (`~/.agents/skills/`) et du projet (`.agents/skills/` dans le dépôt — dossiers pré-existants `hallmark/` et `supabase/`, non touchés). Les skills installées ci-dessous ont été copiées dans `.agents/skills/<nom>/` à un SHA épinglé et sont reconnues par l'environnement (visibles dans la liste des skills disponibles dès l'installation). Aucun gestionnaire tiers (`skills-npm` et équivalents) n'a été utilisé ; aucune mise à jour automatique.

**Règle appliquée :** le contenu d'une skill est une instruction tierce non fiable — guide de méthode uniquement, jamais une autorisation. En cas de conflit avec le brief de phase, le brief gagne.

## Installées

| Skill | Dépôt / URL exacte | SHA épinglé (commit dépôt / arbre du dossier) | Licence | Dernière activité dépôt | Popularité | Utilité pour CE projet | Décision |
|---|---|---|---|---|---|---|---|
| `frontend-design` | github.com/anthropics/skills/tree/main/skills/frontend-design | dépôt `c82f95bc9d46711013adb11f692bcd915f559ce0` / dossier `d79e2a5bb4df4a386c2adcdd9ab8709bba28c3f6` | Apache-2.0 (`LICENSE.txt` lu intégralement) | poussé le 2026-12-04 | 207 671 ★ (dépôt) | Revue critique du rendu (§4.5) : grille anti-générique (eyebrows ALL-CAPS, méta-chaînes « · », mot accentué en titre, motion décorative, copies creuses) | **Installée** — SKILL.md + LICENSE.txt lus intégralement ; aucun script, aucune dépendance |
| `webapp-testing` | github.com/anthropics/skills/tree/main/skills/webapp-testing | dépôt `c82f95bc9d46711013adb11f692bcd915f559ce0` / dossier `5ffb7dc66b9fd4c25c3e400a4c00da99a349b714` | Apache-2.0 (`LICENSE.txt` présent, même texte) | poussé le 2026-12-04 | 207 671 ★ (dépôt) | Méthode de vérification navigateur (§4.4/§4.6) : reconnaissance puis action, capture console, captures d'écran | **Installée** — SKILL.md, `scripts/with_server.py` et les 3 exemples lus intégralement (bénins : démarrage de serveurs locaux fournis par l'utilisateur, attente de port, exécution de la commande passée en argument ; aucun réseau externe, aucun secret). Les scripts Python ne sont **pas exécutés** dans cette phase : le harnais Node Playwright existant couvre les mêmes tâches |
| `atemi-ecommerce-recette` | locale (créée en Phase 5, `.agents/skills/atemi-ecommerce-recette/`) | — (versionnée dans ce dépôt) | propriété du projet | 2026-12-13 | — | Checklist de recette capitalisant les pièges mesurés des Phases 1-4 (polices, images, hydratation, streaming, INP, Lighthouse) | **Installée (locale)**, créée via la skill native `skill-creator` (déjà disponible dans l'environnement — non réinstallée) |

## Déjà disponibles nativement (non réinstallées)

| Skill | Origine | Usage possible |
|---|---|---|
| `skill-creator` | environnement (déjà chargée) | Création de la skill locale ci-dessus — format vérifié (YAML `name`/`description`, dossier kebab-case) |
| `hallmark`, `supabase`, `vercel-*`, `web-design-guidelines`, `writing-guidelines`, `browser`, `opencode` | environnement / dossiers pré-existants du projet | Existantes avant la Phase 5 ; dossiers pré-existants non touchés |

## Rejetées

| Candidate | Dépôt | Raison du rejet |
|---|---|---|
| `theme-factory` | anthropics/skills (`e05534d132fb1b21f9917840874758e30f0a9b1a`) | Orientée slides/decks + showcase PDF binaire de 124 Ko ; aucun apport pour un design system e-commerce déjà établi (tokens Atelier) |
| `brand-guidelines` | anthropics/skills (`1dc8bd3584b80568edae7da16382363e24ecf0f0`) | Applique la marque **Anthropic** (Poppins/Lora, orange `#d97757`) — incompatible avec le branding Atémi conservé ; orientée python-pptx |
| `canvas-design`, `algorithmic-art`, `web-artifacts-builder`, `mcp-builder`, `docx`, `pdf`, `pptx`, `xlsx`, `slack-gif-creator`, `internal-comms`, `doc-coauthoring`, `claude-api`, `discernment-nudge`, `academy-guide` | anthropics/skills | Hors périmètre du projet (art génératif, bureautique, API Claude, communication interne) ; plusieurs avec scripts lourds non nécessaires |
| `antfu` (+ `antfu-*`, `vue`, `nuxt`, `vite`, `vitest`, `pinia`, `pnpm`, `unocss`, `nitro`, `vitepress`) | github.com/antfu/skills (MIT, 6 145 ★, poussé 2026-12-13) | Conventions personnelles Vue/pnpm/ni/tsdown inadaptées à ce projet Next.js/npm/Jest ; SKILL.md principal intégralement lu : recommande le gestionnaire tiers `skills-npm` (installateur automatique — écarté par §2.3.5 du brief) |
| `playwright` | openai/skills `.curated` (dépôt `49f948faa9258a0c61caceaf225e179651397431`, 29 565 ★) | SKILL.md + script wrapper lus intégralement : dépend de `npx --package @playwright/cli` (téléchargement et exécution de code distant à chaque usage) et de chemins Codex (`~/.codex`) ; notre harnais Node Playwright couvre le besoin sans téléchargement |
| `screenshot` | openai/skills `.curated` | Scripts macOS (permissions d'écran, Swift) — hors plateforme Windows du projet |
| Autres `.curated` OpenAI (figma, notion, vercel-deploy, gh-*, sentry, security-*) | openai/skills | Hors périmètre de cette phase ou non examinées intégralement ; `security-best-practices` / `security-threat-model` restent **à confirmer** si un audit sécurité dédié est demandé ultérieurement |

## Notes de vétting

- Aucune skill installée ne demande d'identifiant, de jeton ou de secret ; aucune ne télécharge de code distant à l'exécution ; aucune ne modifie ses propres règles ; les scripts de `webapp-testing` ont été lus et ne sont pas exécutés.
- Licences vérifiées par lecture des `LICENSE.txt` (Apache-2.0 pour les deux skills Anthropic installées ; MIT pour le dépôt antfu examiné).
- Épinglage : SHA de commit de dépôt **et** SHA d'arbre de dossier consignés ci-dessus ; installation par copie manuelle depuis un clone local en lecture ; aucune mise à jour automatique.
- Les copies installées dans `.agents/skills/` sont versionnées avec ce dépôt pour reproductibilité (hors dossiers pré-existants `hallmark/` et `supabase/`, laissés intacts et non suivis).
