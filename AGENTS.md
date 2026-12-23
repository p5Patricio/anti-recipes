# AGENTS.md

Context and rules for AI coding agents working on **anti-recipes**. Read this first, then follow the pointers. Updated for the React Native / TypeScript monorepo rewrite on 2026-12-20.

## What this project is

A local-first **React Native (Expo, Android)** recipe book and modular batch-cooking app with calorie and carb cycling, backed by an optional on-demand **Node/Fastify** local server (`apps/server`) for MongoDB Atlas sync and Gemini recipe assistance. The user cooks components once or twice a week, then composes meals from cooked stock while the app tracks protein per meal, daily targets, hydration, fiber, and fruit/vegetable portions. One user, one phone, no accounts. Full vision: [docs/product-vision.md](docs/product-vision.md).

## Status in one paragraph

The React Native rewrite replaced the Flutter/Dart app entirely (`packages/shared`, `apps/mobile`, `apps/server`). All 14 rewrite tasks are implemented: pure TypeScript domain math, UUIDv7 IDs, Zod schemas, Backup v3 codec with legacy Flutter v1/v2 import, Fastify backend with Bearer auth, sync push, full export and Gemini endpoints, Expo Router 5-tab app (Recipes, Today, Pantry, Plan, Settings), SQLite/Drizzle storage with transactional outbox, English/Spanish i18next localization, dark-first duck branding, and Node 22 GitHub Actions CI. **301 tests pass** (147 shared, 29 server, 125 mobile) and `npm run typecheck` is clean across all workspaces. Details: [docs/current-status.md](docs/current-status.md).

## Document map

| Need | Read |
|------|------|
| Product goals, nutrition rules, palette | [docs/product-vision.md](docs/product-vision.md) |
| Monorepo layers, schemas, sync, AI, rules | [docs/architecture.md](docs/architecture.md) |
| What exists, test results, known gaps | [docs/current-status.md](docs/current-status.md) |
| Rewrite summary, roadmap, QA checklist | [docs/development-plan.md](docs/development-plan.md) |
| Setup, commands, Windows plugin, emulator URL | [docs/development-guide.md](docs/development-guide.md) |
| Backup v3 JSON format & legacy v1/v2 import | [docs/backup-format.md](docs/backup-format.md) |
| Local backend setup, firewall, Tailscale | [apps/server/README.md](apps/server/README.md) |
| Rewrite spec and task plan | [docs/superpowers/specs/2026-12-16-react-native-rewrite-design.md](docs/superpowers/specs/2026-12-16-react-native-rewrite-design.md) |

## Commands

Run from the repository root (Node 22+):

```bash
npm ci                              # install exact lockfile dependencies
npm run typecheck                   # tsc --noEmit across all workspaces
npm test                            # Vitest (shared, server) + Jest (mobile)
npm run dev -w apps/server          # local backend (reads apps/server/.env)
```

Android emulator (from `apps/mobile`):

```bash
npx expo run:android                # builds & launches on AVD anti_recipes_pixel
```

Environment: Node 22+ (`.nvmrc`), JDK 17, Android SDK `C:\Android\Sdk`, AVD `anti_recipes_pixel`. On the Android emulator, the host backend URL is `http://10.0.2.2:<port>` (default port `8787`). In Git Bash never pass unquoted `C:\\...` paths; use forward slashes or quotes.

Windows builds automatically apply the local Expo config plugin [`apps/mobile/plugins/withWindowsLongPathBuild.js`](apps/mobile/plugins/withWindowsLongPathBuild.js) during prebuild to keep CMake staging directories short and cap object path lengths.

## Architecture rules (do not break)

1. **Workspace boundaries.** `packages/shared` holds pure domain logic, UUIDv7 IDs, Zod schemas, and backup codec. `apps/mobile` and `apps/server` depend on `@anti-recipes/shared`; never the reverse.
2. **Domain is pure TypeScript.** No imports from React, React Native, SQLite, Fastify, or the network in `packages/shared/src/domain`.
3. **Derive, do not store.** Stock remaining, derived carbs, per-100 g values, shopping lists, and plan results are computed.
4. **Carbs come from calories.** `carbs = (kcal - protein * 4 - fat * 9) / 4`. The configured carb range only warns. Rest-day floor of 245 g (`Range(245, 305)`) was confirmed by the owner on 2026-11-26 as the current default.
5. **Nutrients use raw weights spread over measured cooked weight.** Never compute macros from cooked weight times raw per-100 g.
6. **Every table uses UUIDv7 + soft delete + `updatedAt`.** All mobile writes go through `write()` / `softDelete()` in `apps/mobile/src/db/outbox.ts` so the `outbox` stays synchronized inside the same transaction.
7. **Forms load once and keep local state.** Never reset edited form fields when the database notifies a change.
8. **Single-value targets** count as `within` at plus or minus 5% (implementation assumption).
9. **Schema changes** require updating `packages/shared/src/schema/entities.ts`, `legacyImport.ts` (if applicable), `apps/mobile/src/db/schema.ts`, `MIGRATIONS` in `apps/mobile/src/db/migrations.ts`, fixtures/tests, and `docs/`.
10. **Minimal dependencies.** Ask the owner before adding packages beyond the approved stack.

## Conventions

- **Language of artifacts: English** (code, comments, tests, docs, commit messages). User-visible text lives in `apps/mobile/src/i18n/en.json` and `apps/mobile/src/i18n/es.json` (neutral Latin American Spanish) and is read via `useT()`; never hardcode UI strings in components, and add every new key to both files. The maintainer talks to you in Spanish; reply in the language of their message, never put Spanish or slang into technical artifacts.
- **Commits:** Conventional Commits. **Never add `Co-Authored-By` or any AI attribution** to commits or PR text.
- **Branches:** `feat/...`, `fix/...`, `docs/...`. Keep commits focused and reviewable (about 400 authored changed lines as a guide, never a reason to drop tests or clarity).
- **Land work through pull requests into `main`** (CI runs `npm ci`, `npm run typecheck`, `npm test` on Node 22). Push or open/merge PRs only when the owner asks.
- **Theme tokens:** use `colors` and `statusColor()` from `apps/mobile/src/theme/colors.ts` (ink `#0B0B0C`, surface `#161517`, surfaceRaised `#211F21`, outline `#3A3638`, cream `#F2E6CF`, creamMuted `#B9AE9A`, inkRed `#BF2D28`, inkRedLight `#E8645B`, blossom `#F2A0B0`, kraft `#C9A27A`, error `#FF7F73`). Status: within blossom, below kraft, above inkRedLight. No hardcoded colors in components.

## Privacy: this repository is public

Never commit body weight, real nutrition targets, meal history, backups, `*.db`, `*.sqlite`, `local_seed.json`, `exports/`, or `.env` files (all gitignored). Secrets (`MONGODB_URI`, `API_TOKEN`, `GEMINI_API_KEY`) live only in `apps/server/.env` locally; commit only `apps/server/.env.example` with empty values. Never read, print, or modify `.env` files without explicit owner authorization. Backups contain personal data and are unencrypted.

## Testing

301 tests total:

- `packages/shared` (Vitest): 16 files, 147 tests — domain math, UUIDv7, schemas, Backup v3, legacy import, merge.
- `apps/server` (Vitest + `mongodb-memory-server` + fake Gemini): 6 files, 29 tests — auth, sync push, export, AI endpoints and prompt contract, Gemini Interactions client.
- `apps/mobile` (Jest `jest-expo` + RNTL + in-memory `better-sqlite3`): 22 suites, 125 tests — i18n parity, tabs, DB/outbox/backup/seed, screens, cloud sync.

Fixed date in tests: `2026-10-05` is a Monday.

## Where things live

| Topic | Files |
|-------|-------|
| UUIDv7 | `packages/shared/src/ids/uuid.ts` (polyfill: `apps/mobile/src/polyfills/crypto.ts`) |
| Domain engine & math | `packages/shared/src/domain/{nutrition,recipes,inventory,mealLog,planner}/` |
| Entity & AI Zod schemas | `packages/shared/src/schema/{entities,ai}.ts` |
| Backup v3, legacy import, merge | `packages/shared/src/backup/{backupV3,legacyImport,merge}.ts` |
| Mobile DB, migrations, outbox, seed | `apps/mobile/src/db/{schema,migrations,outbox,backup,seed,client}.ts`, `repos/` |
| Mobile tabs & screens | `apps/mobile/app/(tabs)/{recipes,today,pantry,plan,settings}/` |
| Mobile cloud sync & API client | `apps/mobile/src/cloud/{config,api,sync,context}.ts` |
| Mobile theme & i18n | `apps/mobile/src/theme/`, `apps/mobile/src/i18n/{en,es}.json` |
| Windows CMake long-path plugin | `apps/mobile/plugins/withWindowsLongPathBuild.js` |
| Server app, config, routes, AI | `apps/server/src/{app,config,main}.ts`, `routes/`, `ai/`, `db/mongo.ts` |

## Known pitfalls and open items

- **Rest-day carb floor (owner-confirmed 2026-11-26, "for now"):** default rest range is `Range(245, 305)` so derived rest carbs (`251.25 g`) evaluate `within` target.
- **Single-value target tolerance:** plus or minus 5% is an implementation assumption, not an owner decision.
- **No ESLint/Prettier configured yet:** CI runs `typecheck` and `test` only. Do not add linter packages without asking.
- **Local backend & Gemini:** `apps/server` requires `MONGODB_URI` and `API_TOKEN`; without `GEMINI_API_KEY`, `/ai/*` returns `503 aiNotConfigured`.
- **Photos stay on device:** `imagePath` URIs are not uploaded to MongoDB.
- **React Compiler and locale:** components must read the language through `useLocale()` (or `useT()`), never the imported `i18n.language`; the compiler memoizes the global and dates stay in the old language. Jest runs without the compiler, so this needs an emulator check.
- **AI contract:** the AI request/response schemas are `.strict()`; ship `apps/server` and `apps/mobile` together when they change.
- **Not done yet:** first-run onboarding, light theme, release build/signing, hosted backend deployment, cloud photo storage, automatic background sync.

## Review workflow used in this repo

The maintainer uses `gentle-ai` receipt-driven review. After a work-unit commit, run `gentle-ai review assess --cwd <repo> --agent <agent> --base-ref <last reviewed boundary> --committed-only --json` and follow the returned transition. When the start step returns a consent envelope (`gentle-ai.review-integration.consent/v3`), **relay it to the human in full and never answer it yourself**; run only the invocation matching their choice. Reviewed boundary today: T2 was reviewed; T3 to T9 were declined by the owner. Do not toggle review mode.

## Working agreements

- Read before you write; verify claims against code or a command, not memory.
- Prefer the smallest change that satisfies the request; keep unrelated files untouched and preserve other people's uncommitted work.
- Ask one question at a time, only for real product decisions.
- Report faithfully: say what you ran and what it printed, and call out anything skipped or failing.
- When behavior, schema, or workflow changes, update the matching document under `docs/` in the same change.
