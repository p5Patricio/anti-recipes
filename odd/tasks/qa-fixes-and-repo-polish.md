# QA fixes and repo polish

Objective: fix every bug found in the 2026-12-23 emulator QA run, verify on the emulator, update docs, make the GitHub repository professional, and merge to main.
Branch: fix/qa-bugs-and-repo-polish · Delivery: single PR (owner asked to merge when verified) · Runners: Vitest (shared, server), Jest (mobile).

## Specs

- S1 Spanish Pantry header title is not clipped ("Desp..." today) by the header actions "Armar comida" / "Registrar tanda cocinada".
- S2 Dates follow the active language immediately: after ES -> EN, Today shows "Wed, Dec 23", not "mié, 23 dic" (same for other date labels).
- S3 Recipe editor step "Technique" input is multiline and wraps long text.
- S4 AI recipe draft reuses existing tool names instead of near-duplicates ("Chef's knife" vs "Chef knife", "Meal-prep containers" vs "Meal prep containers"); matching tolerates case, accents, hyphens, apostrophes and spacing.
- S5 "Log as meal" pre-fills one meal-sized portion (scaled to the protein-per-meal target, capped at the full batch) instead of the full batch, and returns to Today after saving. (Owner-approved assumption: recipes have no servings field; scale by protein.)
- S6 "Fill macros with AI" also suggests the ingredient category (protein, carb, vegetable, fruit, fat, other) when the category is still "other".
- S7 Today "left/over" amounts are consistent with the rounded consumed/target shown (no "55 / 70 g" with "16 g left").
- S8 Fruit/veg chip after 0 -> 1 with goal 1-3: verify on emulator; fix only if reproduced.
- S9 Plan start date never stays in the past: a stored past start date defaults to today.
- S10 Docs updated and repo professional: README, MIT LICENSE (owner choice 2026-12-23), CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, PR template, GitHub description/topics.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1 S2 S3 S7 | delegated (parallel unit, ui-i18n) | in progress | |
| T2 | S4 S6 | delegated (parallel unit, ai) | in progress | |
| T3 | S5 S9 | delegated (parallel unit, meal-plan) | in progress | |
| T4 | S10 | inline | in progress | |
| T5 | S1-S9 | delegated to Helium (emulator QA) | pending | |
| T6 | all | inline (docs, PR, merge) | pending | |

## Log

- L1 (2026-12-23, owner): "Corrige todos los bugs de una vez en una rama y cuando compruebes que esta funcionando lleva todo a main ya actualiza la documentacion del proyecto y tambien quiero que dejes profesional el repositorio en github"
- L2 (2026-12-23): License chosen by owner: MIT.
- L3: Root causes mapped by explorer; S8 not reproducible from code ("On target" label exists, today.test covers it).
