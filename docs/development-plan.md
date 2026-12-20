# Development plan

This document records how the **React Native rewrite** was delivered and what remains open next.

## Part 1: React Native rewrite (Tasks 1–14)

Following the design spec ([docs/superpowers/specs/2026-12-16-react-native-rewrite-design.md](superpowers/specs/2026-12-16-react-native-rewrite-design.md)) and implementation plan ([docs/superpowers/plans/2026-12-16-react-native-rewrite.md](superpowers/plans/2026-12-16-react-native-rewrite.md)), the Flutter app was replaced with a TypeScript npm-workspaces monorepo:

| Task | Deliverable |
|------|-------------|
| 1 | Monorepo scaffold (`packages/shared`, `apps/mobile`, `apps/server`), monotonic UUIDv7 IDs |
| 2 | Pure TypeScript nutrition core (`Range`, `Nutrients`, `deriveCarbs`, `NutritionPlan`, `NutritionEngine`) |
| 3 | Recipe, yield, and inventory math |
| 4 | Meal log, batch planner, and shopping list domain |
| 5 | Zod schemas for all 16 entities, Backup v3 codec, legacy Flutter v1/v2 importer, merge logic |
| 6 | Fastify local backend (`apps/server`) with Bearer auth, `GET /health`, `POST /sync/push`, `GET /export` |
| 7 | Gemini endpoints (`/ai/recipe-from-ingredients`, `/ai/ingredient-macros`) with strict Zod validation |
| 8 | Expo scaffold, dark theme tokens, i18next (`en`/`es`), 5-tab navigation (Recipes, Today, Pantry, Plan, Settings), duck branding |
| 9 | Local SQLite/Drizzle schema, bundled migrations, transactional outbox, repos, seed and reversible seed-name translation |
| 10 | Recipes tab (library, photo picker, search, kind filters, detail, editor, ingredients, tools) |
| 11 | Today dashboard, meal composer (`?recipeId=` prefill), hydration, targets editor |
| 12 | Pantry, batch planner with persisted selection, shopping checklist and text share |
| 13 | Settings, local backup export/restore, cloud sync screen, Gemini buttons gated by `/health` |
| 14 | Remove Flutter/Dart files, move branding assets, switch CI to Node 22, rewrite docs, emulator verification |

The original Flutter MVP logbook remains as historical reference in `odd/tasks/anti-recipes-mvp.md`.

## Part 2: Verification & follow-up QA checklist

### Core flow check (emulator or device)

- Create an ingredient and a recipe (with optional photo), verify macros per serving.
- Log the recipe as a meal from recipe detail (**Log as meal**), verify it appears on Today with accurate totals and protein status.
- Log a batch with a measured cooked weight different from expected; confirm yield note and stock tracking.
- Plan a block of days with protein and carb bases, confirm persisted selection and shopping checklist.
- Export a local Backup v3 JSON file, modify data, and restore it (merge keeps newer edits).
- Attempt restoring an invalid/corrupted JSON file and confirm nothing changes with a clear error message.
- Start `apps/server`, configure `http://10.0.2.2:8787` (emulator) or LAN IP (phone) and `API_TOKEN`, press **Sync now**, call `GET /export`, and restore the exported JSON in the app.
- Verify AI endpoints return `503` when `GEMINI_API_KEY` is unset and draft/fill forms unsaved when configured.

## Part 3: Candidate next phases (proposals, not commitments)

### Phase 1: Polish & hardening

- **First-run onboarding** to configure targets and explain the day-type cycle.
- **Release build & signing** configuration (APK/AAB) and CI build check.
- **Optional ESLint / Prettier** setup (requires owner approval before adding dependencies).
- **Jest open-handle cleanup** (`A worker process has failed to exit gracefully` warning observed during `npm test -w apps/mobile`).
- **Light theme variant** and optional system theme following.
- **Accessibility & Spanish copy review** (contrast audit, text scaling, native speaker review).

### Phase 2: Cloud & AI extensions

- **Real MongoDB Atlas & Gemini end-to-end validation** against the owner's configured `apps/server/.env`.
- **Cloud photo storage** (currently photos remain on-device only).
- **Hosted backend deployment** option (Render/Fly/Cloud Run) for syncing outside home without Tailscale.
- **Backup encryption** or passphrase protection.
- **Incremental pull sync** (currently pull is via `GET /export` + JSON restore).

### Phase 3: Product ideas

- Weekly adherence review (protein, kcal, hydration, fiber).
- Body weight trend over time (optional).
- Barcode / public food database ingredient import.
- Cooking-day reminders.
- iOS support.

## How to pick up work

1. Read [AGENTS.md](../AGENTS.md) and [current-status.md](current-status.md).
2. Follow [development-guide.md](development-guide.md) for commands and conventions.
3. Keep changes small and focused with matching tests and docs.
