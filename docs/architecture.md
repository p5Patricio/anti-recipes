# Architecture

## Stack

| Concern | Choice |
|---------|--------|
| Monorepo | npm workspaces (`packages/shared`, `apps/mobile`, `apps/server`), Node 22+ |
| Shared domain & schemas | Pure TypeScript, `zod` v3, Vitest |
| Mobile app | Expo (SDK 58), React Native 0.88, React 19, `expo-router`, Android (`com.antirecipes.app`) |
| Local storage | `expo-sqlite` + Drizzle ORM, bundled SQL migrations, transactional `outbox` table |
| Mobile localization & secrets | `i18next` + `react-i18next` + `expo-localization`, `expo-secure-store` |
| Mobile media & files | `expo-image-picker`, `expo-file-system`, `expo-document-picker`, `expo-sharing` |
| Local backend | Fastify 5, official `mongodb` driver (Atlas), `@google/genai`, `tsx` |
| Tests | Vitest (`packages/shared`, `apps/server` with `mongodb-memory-server`), Jest (`jest-expo`) + React Native Testing Library (`apps/mobile` with in-memory `better-sqlite3`) |

Dependencies are intentionally constrained. Ask the owner before adding packages outside the approved stack.

## Monorepo layout and dependency rule

```
packages/shared   <-  apps/mobile (SQLite, React Native, Expo)
                  <-  apps/server (Fastify, MongoDB, Gemini)
```

- **`packages/shared/src/domain`** is pure TypeScript: no imports from React, React Native, SQLite, Fastify, or the network. Every nutrition, yield, meal-log, planner, and shopping-list rule lives here.
- **`packages/shared/src/schema`** defines strict Zod schemas for all 16 entities (`ENTITY_NAMES` in foreign-key order) and both Gemini payloads (`RecipeDraft`, `IngredientMacros`). TypeScript row types are inferred from these schemas.
- **`packages/shared/src/ids/uuid.ts`** generates monotonic UUIDv7 strings using `globalThis.crypto.getRandomValues` (polyfilled on Hermes by `apps/mobile/src/polyfills/crypto.ts` using `expo-crypto`).
- **`packages/shared/src/backup`** implements the Backup v3 codec (`parseBackup`, `serializeBackup`), legacy Flutter v1/v2 importer (`legacyToV3`), and last-write-wins merge (`mergeRows`).

## Mobile app architecture (`apps/mobile`)

### Navigation

`expo-router` hosts five tabs under `app/(tabs)/_layout.tsx`, in order:

1. **Recipes** (`recipes/`) — searchable recipe book filtered by `RecipeKind`, photos, macros per serving, detail view with **Log as meal** (prefills one meal-sized portion: raw lines scaled so protein reaches the protein-per-meal midpoint, capped at the full batch; recipes without protein are split by meals per day; saving returns to Today), editor with optional AI draft generation.
2. **Today** (`today/`) — daily targets, macro progress, 3 meal slots, protein-per-meal bars, hydration quick-add/undo, fruit and vegetable steppers.
3. **Pantry** (`pantry/`) — batch cooking log, yield-deviation feedback, remaining stock list, batch detail.
4. **Plan** (`plan/`) — reverse batch planner and grouped shopping checklist with text export.
5. **Settings** (`settings/`) — targets, ingredients, tools, language override, local backup export/restore, and cloud sync/restore.

Stack routes outside tabs: `compose.tsx` (meal composer, accepts `?recipeId=` to prefill), `targets.tsx`, `ingredients/{index,edit}.tsx`, `tools/{index,edit}.tsx`.

### Local SQLite schema and outbox

Sixteen entity tables in `apps/mobile/src/db/schema.ts` mirror `ENTITY_NAMES`, plus an `outbox` table and `__drizzle_migrations`. Every entity table carries:

- `id TEXT PRIMARY KEY` (UUIDv7)
- `updated_at INTEGER NOT NULL` (epoch ms)
- `deleted_at INTEGER NULL` (soft-delete tombstone)

| Table (`snake_case` SQL / `camelCase` entity) | Purpose |
|-----------------------------------------------|---------|
| `user_profiles` / `userProfiles` | Optional body weight, daily protein & fat, meals per day, protein-per-meal range |
| `day_type_targets` / `dayTypeTargets` | Per day type (`training`, `rest`): kcal, carbs, fiber, water, fruit, vegetable ranges |
| `week_schedule` / `weekSchedule` | Weekday 1-7 mapped to a day type |
| `ingredients` / `ingredients` | Name, category, fruit/veg flags, optional serving size, raw macros per 100 g |
| `tools` / `tools` | Cooking tools with optional local `image_path` |
| `recipes` / `recipes` | Name, `kind`, expected yield factor, notes, optional local `image_path`, `created_at` |
| `recipe_ingredients` / `recipeIngredients` | Raw grams per ingredient in a recipe |
| `recipe_steps` / `recipeSteps` | Ordered steps: technique, optional temperature, minutes, and tool |
| `recipe_tools` / `recipeTools` | Tools used by a recipe |
| `batch_sessions` / `batchSessions` | Cooking session and covered `YYYY-MM-DD` dates |
| `batch_items` / `batchItems` | Cooked recipe batch: raw total and measured cooked total |
| `meal_logs` / `mealLogs` | One active row per `(date, slot)` with day type snapshot |
| `meal_components` / `mealComponents` | Meal line referencing a `batch_item_id` **or** fresh `ingredient_id` (DB `CHECK` enforces exactly one) |
| `hydration_logs` / `hydrationLogs` | Water entries in ml with `logged_at` timestamp |
| `day_logs` / `dayLogs` | Per-date fruit and vegetable portion counts |
| `app_settings` / `appSettings` | Key-value store (`app_locale`, `active_plan_selection` (a stored start date in the past loads as today), `shopping_checked_ids`) |
| `outbox` | `(entity, id, updated_at)` primary key `(entity, id)` tracking dirty rows waiting to push |

Partial unique indexes (`WHERE deleted_at IS NULL`) enforce uniqueness among active rows without blocking tombstones.

**Single write path:** `write()` and `softDelete()` in `apps/mobile/src/db/outbox.ts` execute inside a transaction that upserts the entity row and its `(entity, id, updated_at)` entry in `outbox` together. All UI reads filter `deleted_at IS NULL`. Two edits to the same row collapse to one outbox entry.

**Derived, never stored:** remaining stock, derived carbs, per-100 g cooked values, shopping lists, and batch plan results.

**Photos:** `pickAndStoreImage()` copies selected photos into `<documentDirectory>/images/<uuid>.<ext>` and stores the URI in `image_path`. Photos stay on device and are not uploaded to MongoDB.

**Seed data:** `seedDatabase()` inserts generic example defaults (`exampleNutritionPlan()`, `exampleWeekSchedule()`), 10 starter ingredients, and 6 starter tools on first run. `syncSeedNames()` reversibly switches seeded names between English and Spanish only when a row still matches the other language's exact seeded name and the target name is free.

### Reactivity and forms

- Screens re-query synchronously from SQLite whenever `DbProvider` notifies a DB version change (`notifyDbChange()`).
- Forms (recipe editor, ingredient/tool editors, targets, composer, cloud settings) load once into local React state so background changes never overwrite user input.

### Cloud sync and Gemini integration

- `CloudConfig` (`baseUrl`, `token`) is persisted in `expo-secure-store` (`src/cloud/config.ts`).
- `createCloudApi()` (`src/cloud/api.ts`) calls the local backend with `Authorization: Bearer <token>`, a 3 s timeout on `GET /health`, a 30 s timeout on sync pushes, and a 120 s timeout on AI requests (Gemini answers can take over a minute).
- `syncNow()` (`src/cloud/sync.ts`) pushes pending outbox rows in batches of 200 per entity in `ENTITY_NAMES` order, clears each batch only after a `2xx` response (preserving entries modified locally during flight via `updated_at <= pushed.updatedAt`), and stops on the first failure so retries are idempotent and lossless.
- AI buttons in the recipe editor and ingredient form are enabled only when `GET /health` succeeds. Returned drafts/macros populate unsaved form state for user review; nothing is saved automatically.

## Backend architecture (`apps/server`)

Fastify server designed to run locally on the owner's PC on demand (binds to `0.0.0.0`, default port `8787`), while remaining deployable to a host unchanged.

- Configuration loads from `apps/server/.env` (optional, via Node 22+ `process.loadEnvFile`) or process environment variables: `MONGODB_URI` (required), `API_TOKEN` (required), `GEMINI_API_KEY` (optional), `GEMINI_MODEL` (optional, default `gemini-helium`), `PORT` (optional, default `8787`), `HOST` (optional, default `0.0.0.0`).
- Every route requires `Authorization: Bearer <API_TOKEN>`, compared with `timingSafeEqual` over SHA-256 digests (`401 { error: "unauthorized" }` otherwise).
- One MongoDB collection per entity in `ENTITY_NAMES`, with `_id = row.id`.
- Endpoints:
  - `GET /health` -> `200 { ok: true, version }`
  - `POST /sync/push` -> accepts `{ entity, rows }` (max 500 rows), validates every row with Zod before writing (`400 { error: "invalidRow", index, detail }` with zero writes on failure), then performs conditional last-write-wins upserts (`updatedAt < row.updatedAt` or absent).
  - `GET /export` -> `200` Backup v3 JSON download including tombstones.
  - `POST /ai/recipe-from-ingredients` -> validates input (optionally with `toolNames`, the existing tool catalog, which the prompt tells Gemini to reuse verbatim), calls Gemini with JSON schema, validates `RecipeDraft` and verifies every returned `ingredientId` exists in the request. The draft also carries `expectedYieldFactor` (cooked / raw, at most 3, the editor limit) and structured steps `{ technique, tempC, minutes }` with `null` for no temperature or duration, which the recipe editor fills in for review (`502 badModelOutput` on invalid output, `503 aiNotConfigured` when no key).
  - `POST /ai/ingredient-macros` -> validates input, calls Gemini with JSON schema, validates per-100 g `IngredientMacros` (`>= 0`, `protein + fat + fiber <= 100`, `kcal <= 900`) plus an ingredient `category` (`protein`, `carb`, `vegetable`, `fruit`, `fat`, `other`) that the form applies only while the category is still `other` (`502` or `503` on failure).
- The mobile app matches AI tool names against the catalog with a normalized comparison (case, accents, apostrophes, possessive "'s", hyphens and spacing are ignored) before creating new tools.
- Gemini calls go through the Interactions API (`ai.interactions.create`) with `store: false` and a JSON Schema `response_format`; the legacy `generateContent` API is not used. The schema hints the model, and the shared Zod schemas remain the source of truth.

## Nutrition and planning rules

Ported verbatim from the original Dart domain layer into `packages/shared/src/domain`:

1. **Carbs from the calorie residual:** `carbs = (kcal - protein * 4 - fat * 9) / 4` using the kcal range midpoint. The configured carb range only produces a warning (rest-day default floor: 245 g, range `245..305`, giving 251.25 g derived rest carbs as `within`).
2. **Protein per meal:** `proteinGPerDay / mealsPerDay`, compared against the configured band (50-55 g default).
3. **Cooked-yield math:** raw ingredient nutrients spread over **measured** cooked weight; never cooked weight times raw per-100 g.
4. **Stock remaining:** `cookedTotalG - sum(mealComponent.grams)`, computed on read; low below 15%, empty at 0.
5. **Single-value targets:** protein, fat, and derived carbs count as `within` at plus or minus 5% (implementation assumption).
6. **Reverse batch planner:** aggregates protein and derived carbs across the selected date range, subtracts fresh additions, leftovers, and fixed vegetable/sauce roles, solves the 2x2 system when protein and carb bases overlap, converts cooked grams to raw via yield factor, and rounds scaled ingredient lines up to 5 g.
7. **Shopping list:** aggregates raw grams across recipes, grouped by category, with serving counts when known and plain-text export.

## Theme and i18n

- Dark-first tokens in `apps/mobile/src/theme/colors.ts`: `ink` `#0B0B0C`, `surface` `#161517`, `surfaceRaised` `#211F21`, `outline` `#3A3638`, `cream` `#F2E6CF`, `creamMuted` `#B9AE9A`, `inkRed` `#BF2D28`, `inkRedLight` `#E8645B`, `blossom` `#F2A0B0`, `kraft` `#C9A27A`, `error` `#FF7F73`.
- Status colors: `within` = blossom, `below` = kraft, `above` = inkRedLight.
- All UI strings live in `apps/mobile/src/i18n/en.json` and `es.json` (neutral Latin American Spanish), enforced by key-parity tests.

## Android build configuration

`apps/mobile/app.json` configures:

- Package `com.antirecipes.app`, dark `userInterfaceStyle`, branding icons/splash under `apps/mobile/assets/branding/`.
- `expo-build-properties` with `android.usesCleartextTraffic: true` so the app can reach the local HTTP backend on LAN or `10.0.2.2`.
- Local config plugin `apps/mobile/plugins/withWindowsLongPathBuild.js` that shortens CMake staging directories and sets `-DCMAKE_OBJECT_PATH_MAX=250` on Windows so deep worktree paths build cleanly after `npx expo prebuild --clean`.
