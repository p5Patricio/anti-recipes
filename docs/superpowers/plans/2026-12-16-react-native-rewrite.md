# React Native Rewrite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In this repository the writers are Antigravity Neon agents and the reviewers are Antigravity Hydrogen agents (`agy`), one task at a time.

**Goal:** Replace the Flutter app with an Expo (React Native) app, a local Node backend and a shared TypeScript package, recipe-first, with MongoDB Atlas sync and Gemini through the backend, then delete all Dart.

**Architecture:** npm workspaces monorepo. `packages/shared` holds pure domain logic, zod schemas and the backup codec. `apps/mobile` is local-first on SQLite with an outbox. `apps/server` is a Fastify server the owner starts on their PC; it writes to Atlas and proxies Gemini.

**Tech Stack:** TypeScript, Expo (current SDK) + expo-router + expo-sqlite + Drizzle ORM + i18next + expo-secure-store + expo-image-picker + expo-document-picker + expo-file-system + expo-sharing, Fastify, mongodb driver, @google/genai, zod, Vitest, Jest (jest-expo) + React Native Testing Library, mongodb-memory-server.

**Spec:** `docs/superpowers/specs/2026-12-16-react-native-rewrite-design.md`

## Global Constraints

- Carbs derived: `carbs = (kcal - protein*4 - fat*9) / 4`; the carb range only warns. Rest-day carb range `Range(245, 305)`.
- Nutrients use raw weights spread over measured cooked weight; never cooked weight times raw per-100 g.
- Derive, do not store: stock remaining, per-100 g values, shopping lists, plan results.
- Single-value targets are "within" at plus or minus 5%.
- Every table: `id TEXT PRIMARY KEY` (UUIDv7), `updated_at INTEGER` (epoch ms), `deleted_at INTEGER NULL`.
- No secret in the app or repo; `MONGODB_URI`, `GEMINI_API_KEY`, `API_TOKEN`, `PORT` only in `apps/server/.env` (gitignored). Commit `apps/server/.env.example` with empty values.
- No personal data committed (`*.db`, `*.sqlite`, backups, `exports/`).
- UI text only from `apps/mobile/src/i18n/en.json` and `es.json` (neutral Latin American Spanish); every key in both.
- Theme tokens exactly: ink `#0B0B0C`, surface `#161517`, surfaceRaised `#211F21`, outline `#3A3638`, cream `#F2E6CF`, creamMuted `#B9AE9A`, inkRed `#BF2D28`, inkRedLight `#E8645B`, blossom `#F2A0B0`, kraft `#C9A27A`, error `#FF7F73`. Status: within blossom, below kraft, above inkRedLight. No hardcoded colors in components.
- Dependencies limited to the Tech Stack line; ask the owner before adding any other.
- Domain code in `packages/shared/src/domain` imports nothing from React, SQLite, Fastify or the network.
- Artifacts in English. Conventional Commits, no `Co-Authored-By` or AI attribution.
- Porting rule: every Dart domain test under `test/**/domain` and `test/core/nutrition` gets a Vitest twin with the same input values and the same expected numbers.

## Review Focus

1. **Sync interrupted mid-run** (backend stops after batch 2 of 5): the outbox keeps undelivered rows, a second "Sync now" delivers them with no duplicates in Atlas. Test in Task 6 and Task 13.
2. **Restore from a broken or foreign JSON** (truncated file, wrong `format`, one invalid row): nothing in the local database changes and the user sees which problem it was. Test in Task 5 and Task 13.
3. **Backend unreachable or wrong token:** "Sync now" and both Gemini actions are disabled or fail with a clear message, never a crash or a silent no-op. Test in Task 6 and Task 13.
4. **Gemini returns malformed or impossible values** (negative grams, protein over 100 g per 100 g, missing fields): the server rejects it with 502 and the app fills nothing. Test in Task 7.
5. **Deletes travel both ways:** a recipe deleted on the phone is tombstoned in Atlas after sync, and a restore never resurrects it. Test in Task 5 and Task 6.

---

### Task 1: Monorepo scaffold, shared package, UUIDv7

**Files:**
- Create: `package.json` (workspaces `apps/*`, `packages/*`; scripts `typecheck`, `test`, `lint`), `tsconfig.base.json`, `.nvmrc` (Node 22), `.gitignore` additions (`node_modules`, `.env`, `.expo`, `dist`)
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/vitest.config.ts`, `packages/shared/src/index.ts`
- Create: `packages/shared/src/ids/uuid.ts`
- Test: `packages/shared/test/ids/uuid.test.ts`

**Interfaces:**
- Produces: `newId(now?: number): string` (UUIDv7, monotonic within the process: counter in `rand_a` with carry when the ms repeats); `isValidUuidV7(s: string): boolean`.

- [ ] **Step 1:** Write tests: 10 000 ids from `newId()` with a frozen `now` are strictly increasing as strings and all pass `isValidUuidV7`; `isValidUuidV7('not-a-uuid') === false`; version nibble is `7`, variant bits `10`.
- [ ] **Step 2:** Run `npm test -w packages/shared` → FAIL (module missing).
- [ ] **Step 3:** Implement `uuid.ts` with `globalThis.crypto.getRandomValues`. Task 8 verifies it exists on Hermes; if not, ask the owner before adding a polyfill.
- [ ] **Step 4:** Run `npm test -w packages/shared` and `npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(shared): monorepo scaffold and UUIDv7 ids`.

### Task 2: Nutrition core

**Files:**
- Create: `packages/shared/src/domain/nutrition/{range,nutrients,dayType,nutritionPlan,nutritionEngine}.ts`
- Test: `packages/shared/test/domain/nutrition/*.test.ts`
- Port from: `lib/core/nutrition/{range,nutrients}.dart`, `lib/features/nutrition_targets/domain/*.dart`; tests from `test/core/nutrition/`, `test/features/nutrition_targets/domain/`

**Interfaces:**
- Produces: `Range { min: number; max: number }`, `type TargetStatus = 'below' | 'within' | 'above'`, `Nutrients { kcal; protein; fat; fiber; carbs }` (numbers, grams), `deriveCarbs(kcal, protein, fat): number`, `DayType` (same members as the Dart enum), `NutritionPlan`, and the engine functions with the Dart names converted to camelCase (for example `NutritionEngine.targetsFor` → `targetsFor`).

- [ ] **Step 1:** Port every test file, same values. Must include: `deriveCarbs` on the rest-day defaults equals `251.25`; rest-day carb range is `{min: 245, max: 305}` and 251.25 is `'within'`; a single-value target 100 is `'within'` for 95 and 105 and `'below'` for 94.9.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement as pure functions over plain objects.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(shared): port nutrition engine`.

### Task 3: Recipe, yield and inventory math

**Files:**
- Create: `packages/shared/src/domain/recipes/{recipeKind,yieldCalculator,recipeNutrition,energyCheck}.ts`, `packages/shared/src/domain/inventory/yieldDeviation.ts`
- Test: `packages/shared/test/domain/recipes/*.test.ts`, `packages/shared/test/domain/inventory/*.test.ts`
- Port from: `lib/features/recipes/domain/`, `lib/features/inventory/domain/`; tests from the matching `test/**/domain`.

**Interfaces:**
- Consumes: `Nutrients`, `deriveCarbs` (Task 2).
- Produces: camelCase ports of every public Dart function and type in those files; `RecipeKind` as a string union with the Dart enum's member names.

- [ ] **Step 1:** Port tests, including the raw-weight-over-cooked-weight case.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(shared): port recipe and yield math`.

### Task 4: Meal log, planner and shopping list domain

**Files:**
- Create: `packages/shared/src/domain/mealLog/{mealTotals,daySummary,proteinSuggestion}.ts`, `packages/shared/src/domain/planner/{planInputs,batchPlan,batchPlanner,shoppingList}.ts`
- Test: matching `packages/shared/test/domain/**`
- Port from: `lib/features/meal_log/domain/`, `lib/features/batch_planner/domain/`; tests likewise.

**Interfaces:**
- Consumes: Tasks 2 and 3.
- Produces: camelCase ports of every public function and type. Dates are `YYYY-MM-DD` strings in domain code (tests use 2026-10-05, a Monday).

- [ ] **Steps 1-4:** Port tests → FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(shared): port meal log and batch planner domain`.

### Task 5: Entity schemas and backup v3 codec

**Files:**
- Create: `packages/shared/src/schema/entities.ts` (one zod schema per table of `lib/core/database/tables.dart`: userProfiles, dayTypeTargets, weekSchedule, ingredients, tools, recipes, recipeIngredients, recipeSteps, recipeTools, batchSessions, batchItems, mealLogs, mealComponents, hydrationLogs, dayLogs, appSettings; same columns in camelCase, plus `id`, `updatedAt`, `deletedAt`, and `imagePath` on recipes and tools)
- Create: `packages/shared/src/backup/{backupV3,legacyImport,merge}.ts`
- Test: `packages/shared/test/backup/*.test.ts`; fixtures `packages/shared/test/fixtures/{v1,v2,v3}.json` (generic example data only)

**Interfaces:**
- Produces:
  - `ENTITY_NAMES: readonly EntityName[]` in foreign-key order; `EntityRow<E>` types.
  - `type BackupV3 = { format: 'anti-recipes-backup'; version: 3; exportedAt: string; tables: { [E in EntityName]: EntityRow<E>[] } }`
  - `parseBackup(json: unknown): { ok: true; backup: BackupV3 } | { ok: false; error: 'notJson' | 'wrongFormat' | 'unsupportedVersion' | 'invalidRow'; detail?: string }` — accepts v1 and v2 (Flutter, see `docs/backup-format.md`) and converts them with `legacyImport`.
  - `legacyToV3(doc, now: number): BackupV3` — integer ids → UUIDv7 assigned in ascending old-id order per table, foreign keys remapped, `updatedAt = now`, `deletedAt = null`.
  - `mergeRows<T extends {id; updatedAt}>(local: T[], incoming: T[]): { upserts: T[] }` — incoming wins only when `incoming.updatedAt > local.updatedAt` or the id is absent locally; tombstones (`deletedAt` set) are rows like any other.

- [ ] **Step 1:** Tests: v3 fixture round-trips; truncated text → `notJson`; `{format:'x'}` → `wrongFormat`; one recipe with `kcal: 'abc'` → `invalidRow` naming the table; v1 fixture converts with order preserved and every FK pointing at an existing id; merge keeps a newer local edit; merge applies a newer incoming tombstone and never replaces a newer local tombstone with an older live row.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(shared): entity schemas and backup v3 codec`.

### Task 6: Backend server, auth, sync push, export

**Files:**
- Create: `apps/server/{package.json,tsconfig.json,vitest.config.ts,.env.example,README.md}`, `apps/server/src/{config,app,main}.ts`, `apps/server/src/routes/{health,sync,export}.ts`, `apps/server/src/db/mongo.ts`
- Test: `apps/server/test/{auth,sync,export}.test.ts` (mongodb-memory-server)

**Interfaces:**
- Consumes: `ENTITY_NAMES`, entity schemas, `BackupV3` (Task 5).
- Produces (HTTP; every route requires `Authorization: Bearer <API_TOKEN>`, else 401 `{error:'unauthorized'}`):
  - `GET /health` → `200 {ok: true, version: string}`
  - `POST /sync/push` body `{ entity: EntityName; rows: EntityRow[] }` (max 500 rows) → `200 {accepted: number}`; 400 `{error:'invalidRow', index}` on schema failure with nothing written.
  - `GET /export` → `200` BackupV3 JSON including tombstones, `Content-Disposition: attachment; filename="anti-recipes-<date>.json"`.
  - `buildApp(deps: { db: Db; token: string; gemini: GeminiClient }): FastifyInstance` for tests.
- Upsert: `updateOne({_id: id, $or: [{updatedAt: {$lt: row.updatedAt}}, {_id: {$exists: false}}]}, ...)` semantics — write only if absent or older; one collection per entity, `_id = id`.

- [ ] **Step 1:** Tests: missing and wrong token → 401; pushing the same batch twice leaves one document per id; an older `updatedAt` does not overwrite a newer document; a tombstone push sets `deletedAt` and export still contains it; one invalid row → 400 and zero documents written.
- [ ] **Step 2:** Run `npm test -w apps/server` → FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** README documents: `npm run dev -w apps/server`, `.env`, binding to `0.0.0.0`, Windows firewall rule, finding the LAN IP, Tailscale as the outside-home option.
- [ ] **Step 6:** Commit `feat(server): local backend with sync push and export`.

### Task 7: Gemini endpoints

**Files:**
- Create: `apps/server/src/ai/{geminiClient,prompts}.ts`, `apps/server/src/routes/ai.ts`, `packages/shared/src/schema/ai.ts`
- Test: `apps/server/test/ai.test.ts` (fake `GeminiClient`)

**Interfaces:**
- Produces:
  - `interface GeminiClient { generateJson(prompt: string, schema: object): Promise<unknown> }` (real implementation with `@google/genai`, structured output; model from env `GEMINI_MODEL`, default the current Flash model).
  - shared `RecipeDraft` zod: `{ name; kind: RecipeKind; servings; ingredients: {ingredientId; rawGrams}[]; steps: string[]; toolNames: string[] }`; `IngredientMacros`: `{ kcal; protein; fat; fiber }` per 100 g, each `>= 0`, `protein + fat + fiber <= 100`, `kcal <= 900`.
  - `POST /ai/recipe-from-ingredients` body `{ locale: 'en'|'es'; ingredients: {id; name}[] }` → `200 RecipeDraft`; ingredient ids not in the request are rejected.
  - `POST /ai/ingredient-macros` body `{ locale; name }` → `200 IngredientMacros`.
  - Any model output failing zod → `502 {error:'badModelOutput'}`; missing `GEMINI_API_KEY` → `503 {error:'aiNotConfigured'}`.
- [ ] **Steps 1-4:** Tests for: valid output passes through; protein 120 → 502; negative grams → 502; unknown ingredient id → 502; no key → 503. FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(server): Gemini recipe draft and macros endpoints`.

### Task 8: Mobile scaffold, theme, i18n, navigation, branding

**Files:**
- Create: `apps/mobile` via `create-expo-app` (TypeScript, expo-router), `apps/mobile/app.json` (Android package `com.antirecipes.app`, dark `userInterfaceStyle`, icon and adaptive icon from `assets/branding/logo_duck_foreground.png` on `#000000`, splash `logo_duck.png` on `#000000`, cleartext traffic allowed via expo-build-properties `android.usesCleartextTraffic: true`)
- Create: `apps/mobile/src/theme/{colors,theme}.ts`, `apps/mobile/src/i18n/{index.ts,en.json,es.json}`, `apps/mobile/app/(tabs)/_layout.tsx` with tabs in order `recipes`, `today`, `pantry`, `plan`, `settings`
- Test: `apps/mobile/test/i18n.test.ts`, `apps/mobile/test/tabs.test.tsx`

**Interfaces:**
- Produces: `colors` object with the Global Constraints tokens; `statusColor(s: TargetStatus): string`; `useT()` (i18next `t`); `setLocaleOverride(l: 'system'|'en'|'es')`.
- en.json/es.json: convert every key of `lib/l10n/app_en.arb` / `app_es.arb` (ICU plurals to i18next plurals), plus new keys for cloud and AI added in later tasks.

- [ ] **Step 1:** Tests: `en.json` and `es.json` have identical key sets; tab order is Recipes, Today, Pantry, Plan, Settings; labels in `es` are Spanish.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** `npm test -w apps/mobile` PASS and `npx expo prebuild --platform android --no-install` succeeds.
- [ ] **Step 5:** Commit `feat(mobile): Expo scaffold, theme, i18n and tabs`.

### Task 9: Local database, repositories, outbox, seed

**Files:**
- Create: `apps/mobile/src/db/{schema,client,migrations}.ts`, `apps/mobile/src/db/repos/*.ts` (one per feature), `apps/mobile/src/db/outbox.ts`, `apps/mobile/src/db/seed.ts`
- Test: `apps/mobile/test/db/*.test.ts` (in-memory SQLite driver)
- Port from: `lib/core/database/{tables,seed_names,app_database}.dart`, `lib/features/*/data/*_dao.dart`

**Interfaces:**
- Consumes: entity schemas (Task 5), domain (Tasks 2-4), `newId` (Task 1).
- Produces:
  - Drizzle tables mirroring the entity schemas, plus `outbox(entity TEXT, id TEXT, updated_at INTEGER, PRIMARY KEY(entity,id))`.
  - `write<E>(tx, entity: E, row): void` — the only write path: sets `updatedAt = Date.now()`, upserts the row and the outbox entry in the same transaction. `softDelete(tx, entity, id)` sets `deletedAt` through `write`. All reads filter `deletedAt IS NULL`.
  - `pendingOutbox(limit: number): { entity; rows }[]`, `clearOutbox(entries)`.
  - `exportBackup(): BackupV3`, `importBackup(b: BackupV3): { applied: number }` using `mergeRows` in one transaction.
  - Repos with the DAO method names in camelCase.
  - Seed with the 10 ingredients and 6 tools and `syncSeedNames(languageCode)` semantics from `seed_names.dart`.
- [ ] **Step 1:** Tests: a write creates one outbox entry; two writes to the same row keep one entry; `softDelete` hides the row and leaves an outbox entry; import of a v3 fixture then export yields equal tables; import never overwrites a newer local row; seed names switch language only when the row still has the other language's seed name.
- [ ] **Steps 2-4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(mobile): SQLite schema, repositories and outbox`.

### Task 10: Recipes tab

**Files:**
- Create: `apps/mobile/app/(tabs)/recipes/{index,[id],edit}.tsx`, `apps/mobile/app/ingredients/{index,edit}.tsx`, `apps/mobile/app/tools/{index,edit}.tsx`, `apps/mobile/src/features/recipes/components/*.tsx`, `apps/mobile/src/lib/images.ts`
- Test: `apps/mobile/test/features/recipes/*.test.tsx`

**Interfaces:**
- Consumes: repos (Task 9), `recipeNutrition` (Task 3).
- Produces: library list with photo thumbnail, search by name, filter chips by `RecipeKind`, macros per serving; detail with ingredients, steps, tools and "Log as meal" (opens the composer of Task 11 prefilled); editor that loads once and keeps local form state; `pickAndStoreImage(): Promise<string | null>` copying into `FileSystem.documentDirectory + 'images/'`.
- [ ] **Step 1:** Tests: search "egg" filters the list; kind filter; macros per serving match the shared function for a fixture; editing a field does not reset when the DB emits a change.
- [ ] **Steps 2-4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(mobile): recipe library, detail and editor`.

### Task 11: Today, meal composer, hydration, targets

**Files:**
- Create: `apps/mobile/app/(tabs)/today/index.tsx`, `apps/mobile/app/compose.tsx`, `apps/mobile/app/targets.tsx`, `apps/mobile/src/features/today/components/*.tsx`
- Test: `apps/mobile/test/features/today/*.test.tsx`
- Port from: `lib/features/meal_log/presentation/`, `lib/features/nutrition_targets/presentation/`

**Interfaces:**
- Consumes: `daySummary`, `proteinSuggestion`, `targetsFor` and repos.
- Produces: same behavior and status colors as the Flutter Today screen; composer accepts `?recipeId=` to prefill.
- [ ] **Steps 1-4:** Port the presentation tests' assertions (totals, statuses, hydration add) → FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(mobile): today dashboard, composer and targets`.

### Task 12: Pantry, planner, shopping list

**Files:**
- Create: `apps/mobile/app/(tabs)/pantry/*.tsx`, `apps/mobile/app/(tabs)/plan/*.tsx`, `apps/mobile/src/features/{pantry,plan}/components/*.tsx`
- Test: `apps/mobile/test/features/{pantry,plan}/*.test.tsx`
- Port from: `lib/features/inventory/presentation/`, `lib/features/batch_planner/presentation/`

**Interfaces:**
- Consumes: `batchPlanner`, `shoppingList`, `yieldDeviation`, repos; planner selection and checklist persisted in `appSettings` (same keys as Flutter `app_settings`).
- [ ] **Steps 1-4:** Port presentation assertions (stock remaining, plan result, checklist survives remount, shopping list share text) → FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(mobile): pantry, batch planner and shopping list`.

### Task 13: Settings, backup, cloud sync, Gemini in the UI

**Files:**
- Create: `apps/mobile/app/(tabs)/settings/{index,cloud,backup,language}.tsx`, `apps/mobile/src/cloud/{api,sync,config}.ts`
- Modify: recipe editor (Task 10) and ingredient form to add the AI buttons
- Test: `apps/mobile/test/cloud/*.test.ts`, `apps/mobile/test/features/settings/*.test.tsx`

**Interfaces:**
- Consumes: `pendingOutbox`, `clearOutbox`, `importBackup`, `exportBackup`, `parseBackup`, server routes (Tasks 6-7).
- Produces:
  - `CloudConfig { baseUrl: string; token: string }` in expo-secure-store; `api.health(): Promise<boolean>` with a 3 s timeout.
  - `syncNow(onProgress?): Promise<{ pushed: number } | { error: 'unreachable' | 'unauthorized' | 'server' }>` — batches of 200 per entity in `ENTITY_NAMES` order; clears a batch only after 2xx; stops at the first failure.
  - "Restore from JSON": expo-document-picker → `parseBackup` → on error show the specific message and change nothing → else `importBackup` and show the count.
  - Local backup export via expo-sharing.
  - AI buttons enabled only when `health()` is true; on 502/503 show `aiBadOutput` / `aiNotConfigured` messages; results open unsaved in the editor/form.
- [ ] **Step 1:** Tests with a fake fetch: failure on batch 2 keeps batches 2+ in the outbox and a rerun pushes them once; 401 → `unauthorized` message; unreachable → AI buttons disabled; invalid JSON file → error shown and row counts unchanged; valid file → rows merged.
- [ ] **Steps 2-4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(mobile): settings, backup, cloud sync and AI actions`.

### Task 14: Remove Flutter, CI, docs, pull request

**Files:**
- Delete: `lib/`, `test/`, `android/`, `ios/` if present, `pubspec.yaml`, `pubspec.lock`, `l10n.yaml`, `analysis_options.yaml`, `.metadata`, any `*.iml`; keep `assets/branding/` (move under `apps/mobile/assets/branding/` and update `app.json`).
- Modify: `.github/workflows/*.yml` → Node 22, `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`.
- Modify: `AGENTS.md`, `README.md`, `docs/{architecture,current-status,development-guide,development-plan,backup-format}.md` for the new stack, commands, backup v3 and the backend.
- Mark superseded: `odd/tasks/cloud-sync-supabase.md` (one Log line).

- [ ] **Step 1:** Run `npm run typecheck && npm test` at the root → all PASS.
- [ ] **Step 2:** `npx expo run:android` on emulator `anti_recipes_pixel`: create a recipe with a photo, log it as a meal, see it on Today, export a backup, start the server against a test Atlas database, Sync now, export from the server, restore that JSON. Record what was observed.
- [ ] **Step 3:** `git ls-files '*.dart' | wc -l` prints `0`.
- [ ] **Step 4:** Commit `chore: remove Flutter app and switch CI to the TypeScript monorepo`, push the branch, open the pull request into `main`, merge after CI passes, close PR #15 as superseded.
