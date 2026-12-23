# Current status

Snapshot: **2026-12-20**. Branch `feat/react-native-rewrite` holds the completed React Native / TypeScript monorepo rewrite (Tasks 1–14) with all Flutter and Dart files removed.

## Summary

The Flutter/Dart app has been replaced by an npm workspaces monorepo (`packages/shared`, `apps/mobile`, `apps/server`). All automated checks pass and core Android emulator flows were exercised end-to-end against `anti_recipes_pixel` (Android 16) and a throwaway in-memory MongoDB server.

| Check | Result | Verified |
|-------|--------|----------|
| `git ls-files '*.dart'` | `0` files | Yes, 2026-12-20 |
| `npm ci --dry-run` | `up to date in 7s` (lockfile valid) | Yes, 2026-12-20 |
| `npm run typecheck` | Clean across all 3 workspaces | Yes, 2026-12-20 |
| `npm test` | **301 tests passing** (147 shared, 29 server, 125 mobile) | Yes, 2026-12-23 |
| `npx expo run:android` (`anti_recipes_pixel`) | `BUILD SUCCESSFUL in 3m 15s`; APK installed; Metro bundled 1845 modules in 1852 ms | Yes, 2026-12-20 |
| Emulator core flow (recipe -> meal -> Today) | Passed | Yes, 2026-12-20 |
| Emulator local backup export & merge restore | Passed (`41 rows` exported via share sheet; `0 rows changed` on re-import) | Yes, 2026-12-20 |
| Emulator cloud sync & `GET /export` restore | Passed (`Unauthorized` pill on bad token, `Backend reachable` + `4 changes pushed` on valid token, `GET /export` 200 OK, restore dialog merged cleanly) | Yes, 2026-12-20 |
| Real MongoDB Atlas & Gemini API calls | Not run (no Atlas/Gemini credentials used during Task 14) | No |
| Release APK/AAB build & signing | Not done | No |

## Test counts by workspace

- **`packages/shared`** (Vitest): 16 files, **144 passed**
- **`apps/server`** (Vitest + `mongodb-memory-server` + fake Gemini): 4 files, **21 passed**
- **`apps/mobile`** (Jest `jest-expo` + RNTL + in-memory `better-sqlite3`): 20 suites, **103 passed** (note: Jest emitted a warning that a worker process failed to exit gracefully and was force exited)

## What exists, by area

- **Recipes (tab 1):** searchable library, `RecipeKind` filter chips, local photo attachment, macros per 100 g cooked, detail view with **Log as meal**, editor with live raw/cooked macro summary and AI button gated by backend health.
- **Today (tab 2):** date header with Training/Rest badge, calorie & macro bars, three meal slots, protein-per-meal status pill, hydration quick-add/undo, fruit and vegetable steppers.
- **Pantry (tab 3):** batch cooking log with yield-deviation feedback, stock remaining list, batch detail.
- **Plan (tab 4):** reverse batch planner, persisted role selection, grouped shopping checklist with text export.
- **Settings (tab 5):** Nutrition targets, Backup (local Backup v3 export via share sheet + merge restore), Cloud & Sync (`expo-secure-store` URL/token, health check pill, outbox **Sync now**, **Restore from JSON**), Language (`system`/`en`/`es` with reversible seed-name translation).
- **Local backend (`apps/server`):** Fastify 5 with timing-safe Bearer auth, `GET /health`, `POST /sync/push` (last-write-wins, max 500 rows), `GET /export` (Backup v3 including tombstones), `POST /ai/recipe-from-ingredients`, and `POST /ai/ingredient-macros`.
- **CI (`.github/workflows/ci.yml`):** Node 22 on Ubuntu running `npm ci`, `npm run typecheck`, and `npm test` on pushes and PRs to `main`.

## Emulator observations (2026-12-20, `anti_recipes_pixel`, Android 16)

- Pre-existing app data on the emulator showed `Grilled chicken` (1 recipe), 1 batch session, 1 meal, and 1 hydration entry.
- Created recipe `Task14 Bowl` (`Protein base`, yield `1`, `Chicken breast` 200 g raw); live summary showed `240 kcal · P 45 · F 5 · C 0 · Fiber 0` total and `120 kcal · P 23 · F 3 · C 0 · Fiber 0` per 100 g cooked. AI button was properly disabled with the notice `AI actions require the local backend to be reachable. Configure it in Settings > Cloud.`
- Tapped **Log as meal** on recipe detail; composer opened prefilled with `Chicken breast` 200 g, `Protein 5 g below 50-55 g`, and `Left today after this meal (rest day): 2035 kcal · 251 g carbs`. Saved meal and confirmed it appeared under **Meal 1** on Today (`240 / 2275 kcal`, `45 / 160 g` protein, `5 / 70 g` fat).
- In **Settings > Backup**, **Export backup** opened the Android share sheet with `anti-recipes-backup-2026-12-20-1237.json` (41 rows, verified `format: "anti-recipes-backup"`, `version: 3`, `recipes: 2`, `mealLogs: 2`). Restoring a 0-byte file cleanly showed `Import failed — This file is not valid JSON. Your current data was not changed.` Restoring the exported file showed the row-count confirmation modal and completed with `Everything was already up to date (0 rows changed).`
- In **Settings > Cloud**, against a throwaway in-memory MongoDB server running on `0.0.0.0:8787` (no `.env` file used): wrong token showed the `Unauthorized` pill; saving `http://10.0.2.2:8787` with the valid token switched the pill to `Backend reachable` with `4 local changes pending sync.` Pressing **Sync now** reported `Sync complete: 4 changes pushed.` and `No pending local changes.` Calling `curl GET http://127.0.0.1:8787/export` returned `200 OK` with `anti-recipes-2026-12-20.json` containing `recipes: 1` (`Task14 Bowl`), `recipeIngredients: 1`, `mealLogs: 1`, and `mealComponents: 1`. Restoring that exported JSON via **Restore from JSON** showed the exact 4-row preview and reported `Everything was already up to date (0 rows changed).`

## QA fixes verified on the emulator (2026-12-23)

Branch `fix/qa-bugs-and-repo-polish`, verified on AVD `anti_recipes_pixel` against the local backend with MongoDB Atlas and Gemini:

- Spanish Pantry title is no longer clipped; its actions sit on their own row.
- Dates switch language immediately (Today showed `Wed, Dec 23` right after ES -> EN) through the reactive `useLocale()` hook.
- The step technique field wraps long text.
- AI drafts reused existing catalog tools in English and Spanish (no new pending tools).
- **Log as meal** prefilled one protein-sized portion of a 1330 g batch and returned to Today after saving.
- **Fill macros with AI** set the category (`Atlantic salmon fillet` -> Protein, `Banana` -> Fruit).
- Today left amounts match the rounded consumed and target values; the fruit chip shows `On target` after 0 -> 1.
- The plan start date defaults to today.

Minor follow-ups seen in that run: the ingredients list shows raw category keys (`fruit`, `protein`), the AI category does not toggle the fruit/vegetable portion switches, and the per-step tool picker lists every catalog tool.

## Known limitations and open items

1. **Rest-day carb floor:** default rest range is `245..305 g` (owner-confirmed 2026-11-26, "for now") so derived rest carbs (`251.25 g`) evaluate `within`.
2. **Single-value target tolerance:** plus or minus 5% is an implementation assumption, not an owner decision.
3. **No ESLint/Prettier configured yet:** CI runs `typecheck` and `test` only.
4. **Jest worker teardown warning:** `npm test -w apps/mobile` passes all 125 tests but logs `A worker process has failed to exit gracefully and has been force exited`.
5. **Photos stay on device:** `imagePath` URIs are not uploaded to MongoDB.
6. **Backups are unencrypted plaintext JSON.**
7. **Not done yet:** first-run onboarding, light theme, release build/signing, hosted backend deployment, cloud photo storage, automatic background sync.
8. **Superseded Flutter task logbook:** `odd/tasks/cloud-sync-supabase.md` is not present on `feat/react-native-rewrite` (it lived on another branch/PR).
