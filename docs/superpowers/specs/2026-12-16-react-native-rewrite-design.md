# React Native rewrite: recipe book first, cloud via a local backend

Date: 2026-12-16. Status: approved by the owner in conversation ("Me suena bien, avanzá con ese diseño, descarta por completo dart y nos quedaremos solo con react native asi que sube todo a main").

## Intent

The app becomes primarily a **recipe book**: the place where the owner's way of cooking lives. The meal tracker (protein per meal, daily targets, hydration, fiber, fruit and vegetable portions, carb cycling) stays as a first-class complement. The codebase moves from Flutter/Dart to **React Native**, and Dart is removed from the repository entirely.

Data gains a cloud copy in **MongoDB Atlas**, reached through a **backend that runs on the owner's PC** only when they start it. **Gemini** helps inside recipes, through that same backend.

## Goals

1. A React Native (Expo, Android) app with feature parity with the current Flutter app: targets and week schedule, ingredient library, tools, recipes (ingredients, steps, tools, yield), pantry/stock from batch sessions, meal composer, Today dashboard with hydration, reverse batch planner with persisted selection and shopping checklist, JSON backup export/import, settings, English and Spanish UI, dark theme and duck branding.
2. Navigation: **Recipes** is the first tab (library with photo, search, filter by kind; each recipe shows macros per serving and a "Log as meal" action). **Today** is the second tab, unchanged in behavior. Pantry, Plan and Settings follow.
3. Local-first: everything works offline on the phone with local SQLite.
4. **Settings > Cloud**:
   - "Sync now": pushes every pending local change to the backend when it is reachable; the backend writes to MongoDB Atlas.
   - "Restore from JSON": imports a JSON file (exported by the backend from Atlas, or a local backup) into the phone.
5. **Gemini inside a recipe**, only through the backend:
   - "Generate recipe from ingredients" (fills a draft the user reviews before saving).
   - "Fill macros for an ingredient" (suggests per-100 g values the user reviews).
   - Disabled with a clear notice when the backend is not reachable.
6. Dart and Flutter files are deleted; the repository holds only the TypeScript monorepo.

## Non-goals (first delivery)

- iOS, web, or a hosted backend (the backend is written so it can be deployed later unchanged).
- Multi-user accounts or sharing.
- Automatic background sync; sync is always a user action.
- Uploading photos to the cloud. Photos live on the phone and are referenced by path; cloud photo storage is a later phase.
- Real-time pull from Atlas to the phone; the return path is the JSON import.

## Anti-goals

- Any secret in the app or the repository: the Gemini key and the MongoDB connection string exist only in the backend's local `.env` (gitignored).
- Changing the nutrition rules while porting. Same numbers, same tests.
- AI output saved without the user reviewing it.
- Personal data committed to the public repository.

## Constraints carried over (from AGENTS.md and the Flutter app)

- Carbs are derived: `carbs = (kcal - protein*4 - fat*9) / 4`; the carb range only warns. Rest-day carb floor 245 g (`Range(245, 305)`).
- Nutrients use raw weights spread over the measured cooked weight.
- Derive, do not store (stock remaining, per-100 g values, shopping lists, plan results).
- Single-value targets count as within at plus or minus 5%.
- Forms load once and keep local state.
- Domain logic is pure TypeScript with no React, SQLite or network imports, unit-tested with exact numbers ported from the Dart tests.
- Theme tokens: ink `#0B0B0C`, surface `#161517`, surfaceRaised `#211F21`, outline `#3A3638`, cream `#F2E6CF`, creamMuted `#B9AE9A`, inkRed `#BF2D28`, inkRedLight `#E8645B`, blossom `#F2A0B0`, kraft `#C9A27A`, error `#FF7F73`. Status: within blossom, below kraft, above inkRedLight.
- UI strings come from `en` and `es` translation files; no hardcoded UI text.
- Ask the owner before adding dependencies beyond those named in this document.

## Approaches considered

1. **Local backend on the PC + outbox push + JSON import back (chosen).** Free, the owner controls when data leaves the phone, secrets stay on the PC. Trade-off: cloud features (sync, Gemini) only work while the PC backend runs and the phone can reach it.
2. **Hosted backend (Render, Fly.io, Cloud Run).** Always reachable, but costs money or cold starts and needs real auth hardening. Kept as a later option: the backend is written to deploy unchanged.
3. **Direct phone-to-Atlas.** Rejected: Atlas Device Sync and Realm reached end of life on 2025-09-30, the Node driver does not run in React Native, and a connection string in the APK exposes the database.

## Architecture

npm workspaces monorepo:

```
apps/mobile      Expo (React Native, TypeScript), Android
apps/server      Node + TypeScript HTTP server (local PC)
packages/shared  zod schemas, types, nutrition engine, backup format, sync contract
```

### Shared package

- zod schemas for every entity; TypeScript types are inferred from them.
- The nutrition engine, yield and recipe math, day summary, batch planner and shopping list, ported from `lib/features/*/domain` and `lib/core/nutrition` with their tests.
- `newId()`: UUIDv7, monotonic within the process.
- Backup format v3 codec (see below).

### Mobile app

- Expo with expo-router (tabs: Recipes, Today, Pantry, Plan, Settings).
- Local SQLite with expo-sqlite and Drizzle ORM; Drizzle migrations bundled in the app.
- Every table has `id TEXT PRIMARY KEY` (UUIDv7), `updated_at INTEGER` (ms), `deleted_at INTEGER NULL` (soft delete, so deletions sync).
- `outbox` table: `(entity, id, updated_at)`; every write marks the row dirty in the same transaction.
- Images: picked with expo-image-picker, copied into the app's document directory, path stored in `image_path` on recipes and tools.
- i18n: i18next with `en.json` and `es.json` (keys ported from `app_en.arb` / `app_es.arb`), device locale with an override in settings. Seeded ingredient and tool names translated as today.
- Cloud settings: backend URL (for example `http://192.168.1.20:8787`) and a shared token, stored with expo-secure-store.
- Android: cleartext HTTP to the LAN address is allowed through the Expo build properties config; Tailscale or a tunnel is the documented option for use outside home.

### Backend

- Fastify, official `mongodb` driver, `@google/genai` for Gemini. Config from `.env`: `MONGODB_URI`, `GEMINI_API_KEY`, `API_TOKEN`, `PORT`.
- Every request needs `Authorization: Bearer <API_TOKEN>`.
- Endpoints:
  - `GET /health` (used by the app to enable or disable cloud actions).
  - `POST /sync/push` with a batch of rows per entity; idempotent upsert by `id`, last write wins by `updated_at`; tombstones kept.
  - `GET /export` returns the whole database as a backup v3 JSON file.
  - `POST /ai/recipe-from-ingredients` and `POST /ai/ingredient-macros`, with Gemini structured output validated by zod before returning.
- One MongoDB collection per entity, `_id` = the UUID.

### Sync and restore

- **Push:** "Sync now" reads the outbox in batches, posts them, and clears each batch only after a 2xx. A failed run leaves the outbox intact; retrying is safe because upserts are idempotent.
- **Restore from JSON:** validates the whole file with zod first, then merges in one transaction: upsert by `id`, the newer `updated_at` wins, tombstones applied. Rows the phone changed after the export are kept. (Owner-facing description: importing never loses a newer local edit.)
- **Backup format v3:** `{ format: "anti-recipes-backup", version: 3, exportedAt, tables: { <entity>: [...] } }`, the same file for local export, backend export and import.
- **Import of old Flutter backups (v1 and v2):** supported once, converting integer ids to UUIDv7 in id order, so the owner can carry existing data from the Flutter app.

### Gemini flows

- "Generate recipe from ingredients": the user picks ingredients from their library, the backend returns a draft (name, steps, quantities, tools); the app opens it in the recipe editor unsaved.
- "Fill macros": the backend returns per-100 g kcal, protein, fat, fiber; the app fills the ingredient form fields; carbs remain derived.

## Testing

- `packages/shared`: Vitest, porting the Dart domain tests with the same exact numbers.
- `apps/server`: Vitest with mongodb-memory-server and a mocked Gemini client.
- `apps/mobile`: Jest (jest-expo) and React Native Testing Library for screens; repository tests against an in-memory SQLite.
- CI (GitHub Actions) replaces the Flutter job: typecheck, lint, all tests.

## Delivery

- Work on branch `feat/react-native-rewrite`, written by Antigravity Neon agents and reviewed by Hydrogen agents, in phases merged into that branch.
- The Flutter code stays on the branch as porting reference until the last phase, which deletes all Dart and Flutter files (`lib/`, `test/`, `android/` Flutter project, `pubspec.*`, `l10n.yaml`, `analysis_options.yaml`) and updates `AGENTS.md` and `docs/`.
- Then one pull request into `main`, merged once CI passes. PR #15 (Dart UUID ids) is closed as superseded.

## Calls made by the builder of this document (owner may correct)

- Full feature parity, including pantry and planner, because Dart is deleted.
- Merge (not replace) on JSON restore.
- Photos stay on the phone in the first delivery.
- Old Flutter backup import supported, to preserve existing data.
- Dart deleted at the end of the branch, not at the start, so agents can read it while porting; `main` never holds a half-built app.

## Left to the builder

- Exact library versions (latest stable at scaffold time; Expo SDK current release).
- Component structure, styling approach within the theme tokens, folder layout inside each app.
- Batch sizes for push, Gemini model choice and prompts.
