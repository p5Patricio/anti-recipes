<p align="center">
  <img src="apps/mobile/assets/branding/logo_duck.png" alt="anti-recipes logo" width="160">
</p>

<h1 align="center">anti-recipes</h1>

<p align="center">
  <a href="https://github.com/p5Patricio/anti-recipes/actions/workflows/ci.yml"><img src="https://github.com/p5Patricio/anti-recipes/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white" alt="Node 22+">
  <img src="https://img.shields.io/badge/Expo-React%20Native-000020?logo=expo&logoColor=white" alt="Expo React Native">
  <img src="https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white" alt="Android">
</p>

Local-first React Native (Expo, Android) recipe book and modular batch-cooking app with calorie and carb cycling, optional on-demand sync to MongoDB Atlas through a local Node backend, and Gemini recipe assistance proxied by that backend.

<p align="center">
  <img src="docs/screenshots/recipes.png" alt="Recipe book" width="200">
  <img src="docs/screenshots/recipe_detail.png" alt="Recipe detail" width="200">
  <img src="docs/screenshots/pantry.png" alt="Pantry" width="200">
  <img src="docs/screenshots/settings_cloud.png" alt="Cloud sync settings" width="200">
</p>

## Features

- **Recipe book first:** searchable library filtered by kind, photo attachments stored on device, macros per serving, ingredients, tools, ordered steps, and one-tap **Log as meal**.
- **Nutrition targets:** training and rest day ranges, weekly schedule, carbs derived from the calorie residual, protein-per-meal checks.
- **Pantry and meal composer:** cooked batches with raw-to-cooked yield tracking, remaining stock, fast meal composition from stock and fresh ingredients.
- **Batch planner and shopping list:** reverse planner from weekly targets to quantities to cook, persisted selection and shopping checklist, copy/share text export.
- **Today dashboard:** calories, macros, three meal slots, protein-per-meal bars, hydration quick-add/undo, fruit and vegetable portions.
- **English and Spanish UI:** i18next with device locale detection, manual override in Settings, and reversible seed-name translation.
- **Backup v3 and legacy import:** local JSON export/import and merge restore; accepts older Flutter v1/v2 backups by converting integer IDs to UUIDv7.
- **Optional cloud sync and Gemini:** push local outbox changes to MongoDB Atlas and export full snapshots via `apps/server`, plus AI recipe drafting and per-100 g ingredient macro suggestions when the backend is reachable.

## Nutrition model

Example defaults (configured in-app, fully editable):

| Item | Default |
|------|---------|
| Protein | 160 g/day, 3 meals of 50-55 g |
| Fat | ~70 g/day |
| Training days | 2400-2500 kcal (carb range 270-305 g) |
| Rest days | 2230-2320 kcal (carb range 245-305 g) |
| Carbs | Derived from `(kcal - protein*4 - fat*9) / 4` |
| Fiber | 30-35 g/day |
| Water | 3.5-4.25 L (training) / 3.0-3.5 L (rest) |
| Fruit / vegetables | 1-3 / 2-3 portions per day |

These are example defaults only. Personal data is configured inside the app and is never committed to this repository.

## Stack

npm workspaces monorepo (Node 22+):

- **`packages/shared`** — Pure TypeScript domain logic (nutrition engine, yield/recipe math, meal log, planner, shopping list), UUIDv7 generator, Zod entity and AI schemas, Backup v3 codec, legacy v1/v2 importer, and merge logic. Tested with Vitest.
- **`apps/mobile`** — Expo + React Native (Android), expo-router, expo-sqlite + Drizzle ORM with an outbox table, i18next, expo-secure-store, expo-image-picker, expo-document-picker, expo-file-system, expo-sharing. Tested with Jest (`jest-expo`) and React Native Testing Library against in-memory SQLite (`better-sqlite3`).
- **`apps/server`** — Fastify HTTP server running on your PC on demand, official `mongodb` driver (Atlas), `@google/genai` (Gemini structured output), Bearer token auth. Tested with Vitest and `mongodb-memory-server`.

## Getting started

```bash
npm ci
npm run typecheck
npm test
```

### Run the mobile app (Android)

```bash
cd apps/mobile
npx expo run:android
```

On the Android emulator, reach a backend running on your host PC at `http://10.0.2.2:8787` (default port `8787`). On a physical phone over Wi-Fi, use your PC's LAN IP (or Tailscale IP outside home). See [apps/server/README.md](apps/server/README.md) for Windows firewall and Tailscale setup.

### Run the local backend (optional)

1. Copy `apps/server/.env.example` to `apps/server/.env` (gitignored — never commit `.env`).
2. Fill in `MONGODB_URI`, `API_TOKEN`, optional `GEMINI_API_KEY` (and optional `GEMINI_MODEL`, `PORT`).
3. Start the server from the repo root:

```bash
npm run dev -w apps/server
```

## Backup & restore

**Settings > Backup** exports the entire local SQLite database as a single JSON file (`anti-recipes-backup-YYYY-MM-DD-HHmm.json`) via the system share sheet. **Restore from JSON** (available under both Backup and Cloud) validates the entire document first, accepts Backup v3 as well as legacy Flutter v1/v2 files, and merges rows in a single transaction using last-write-wins by `updatedAt` (newer local edits and tombstones are never overwritten).

Exports contain personal data and are not encrypted. Do not commit or share them casually. See [docs/backup-format.md](docs/backup-format.md).

## Project structure

```
packages/shared/
  src/
    ids/             # monotonic UUIDv7 generator and validator
    domain/          # pure TS nutrition, recipes, inventory, mealLog, planner
    schema/          # Zod schemas for all 16 entities and AI payloads
    backup/          # Backup v3 codec, legacy v1/v2 importer, mergeRows
  test/              # Vitest unit tests and v1/v2/v3 fixtures
apps/mobile/
  app/               # expo-router routes: (tabs)/{recipes,today,pantry,plan,settings}, compose, targets, ingredients, tools
  assets/branding/   # duck chef logo assets
  plugins/           # withWindowsLongPathBuild.js Expo config plugin
  src/
    cloud/           # SecureStore config, Fastify API client, outbox sync
    components/      # shared dark-theme UI primitives
    db/              # Drizzle schema, migrations, outbox, backup, seed, repos
    features/        # feature components and helpers
    i18n/            # i18next setup, en.json, es.json
    lib/             # backup files, images, formatting
    polyfills/       # crypto.getRandomValues via expo-crypto for Hermes
    theme/           # palette tokens and statusColor()
  test/              # Jest + RNTL tests (in-memory better-sqlite3)
apps/server/
  src/
    ai/              # Gemini client and prompts
    db/              # MongoDB connection, upsert, full export
    routes/          # /health, /sync/push, /export, /ai/*
  test/              # Vitest tests with mongodb-memory-server and fake Gemini
docs/                # architecture, status, plan, guides, backup format
odd/tasks/           # historical task logbooks
```

## Documentation

Start at [docs/README.md](docs/README.md). Contributors and AI agents should also read [AGENTS.md](AGENTS.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and follow the [code of conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Patricio García
