# AGENTS.md

Context and rules for AI coding agents working on **anti-recipes**. Read this first, then follow the pointers. Everything here was verified against the repository on 2026-11-26 (`main` after pull request #10, which delivered Milestone 1).

## What this project is

A local-first **Flutter (Android only)** app for modular batch cooking with calorie and carb cycling. The user cooks components once or twice a week, then composes meals from cooked stock while the app tracks protein per meal, daily targets, hydration, fiber and fruit/vegetable portions. One user, one phone, no backend, no accounts. Full vision: [docs/product-vision.md](docs/product-vision.md).

## Status in one paragraph

The MVP (tasks T0 to T9) is implemented: targets, recipes, pantry and meal composer, Today dashboard, reverse batch planner with shopping list, and JSON backup. The MVP and a GitHub Actions CI workflow are merged into `main` (pull requests #1 to #9). On top of it, **Milestone 1** (schema v3 `app_settings` table, persistence of the planner selection and shopping checklist, rest-day carb floor lowered to 245 g, removal of the empty `shopping/` folders) was merged by pull request #10, a visual rebrand (dark-first theme, duck logo, launcher icon and splash) by pull request #11, and English/Spanish localization by pull requests #13 and #14. Schema v4 (cloud sync phase P1) replaces all integer/natural/composite primary keys with time-ordered UUID v7 text `id` keys across all 16 tables, reserves nullable `image_path` on `recipes` and `tools`, and upgrades the JSON backup to format v2 (with v1 import). 303 tests pass, `flutter analyze` is clean and `dart format` needs no changes. The app booted on an Android emulator, but a human has not walked through all flows. Details: [docs/current-status.md](docs/current-status.md). What to do next: [docs/development-plan.md](docs/development-plan.md).

## Document map

| Need | Read |
|------|------|
| Product goals, nutrition rules, palette | [docs/product-vision.md](docs/product-vision.md) |
| Layers, tables, calculation rules, state | [docs/architecture.md](docs/architecture.md) |
| What exists, branches, known gaps | [docs/current-status.md](docs/current-status.md) |
| Build order and roadmap, QA checklist | [docs/development-plan.md](docs/development-plan.md) |
| Setup, commands, git workflow, test gotchas | [docs/development-guide.md](docs/development-guide.md) |
| Backup JSON format | [docs/backup-format.md](docs/backup-format.md) |
| Original specs and evidence of the MVP build | [odd/tasks/anti-recipes-mvp.md](odd/tasks/anti-recipes-mvp.md) |

## Commands

Run in Git Bash from the repository root. Put Flutter on the path first: `export PATH="/c/src/flutter/bin:$PATH"` (already on the user `PATH` in new terminals).

```bash
flutter pub get
dart run build_runner build -d   # after changing drift tables or DAOs; commit the *.g.dart files
dart format lib test
flutter analyze
flutter test
flutter run -d emulator-5554     # emulator: emulator -avd anti_recipes_pixel
```

Environment: Flutter 3.47.6 (`C:\src\flutter`), JDK 17, Android SDK `C:\Android\Sdk`, AVD `anti_recipes_pixel`. In Git Bash never pass unquoted `C:\\...` paths (backslashes are lost); use forward slashes or quotes.

## Architecture rules (do not break)

1. **Feature-first slices** under `lib/features/<name>/{domain,data,presentation}`; shared code in `lib/core`.
2. **Domain is pure Dart.** No imports of Flutter, drift or Riverpod in `domain/` or `lib/core/nutrition`. Nutrition rules live there and are unit-tested with exact numbers.
3. **Derive, do not store.** Stock remaining, derived carbs, per-100 g values, shopping lists and plan results are computed. Never add a column that caches them.
4. **Carbs come from calories.** `carbs = (kcal - protein x 4 - fat x 9) / 4`. The configured carb range only produces a warning. Do not change the configured ranges or the derivation without an owner decision (see vision doc); the rest-day floor of 245 g from Milestone 1 was confirmed by the owner on 2026-11-26 as the current default.
5. **Nutrients use raw weights spread over measured cooked weight.** Do not compute macros from cooked weight times a per-100 g raw value.
6. **Every drift `watch` trigger needs distinct SQL text** (for example `SELECT 1 AS watch_stock`). drift shares streams by SQL, and identical SQL silently freezes unrelated streams.
7. **Forms load once and keep local state.** Do not make form fields depend on a live stream.
8. **Schema changes** require: bump `schemaVersion`, `onUpgrade` step, regenerate, register the table in `lib/features/backup/data/backup_schema.dart`, extend `test/helpers/backup_fixtures.dart`, add a migration test, update docs. Checklist in [docs/development-guide.md](docs/development-guide.md).
9. **Minimal dependencies.** Current runtime packages: `flutter_riverpod`, `drift`, `drift_flutter`, `file_picker`, `intl` and `flutter_localizations` (SDK). Ask before adding another.
10. **Platform code behind abstractions** (for example `BackupFileGateway`) so tests never touch plugins.

## Conventions

- **Language of artifacts: English** (code, comments, tests, docs, commit messages). User-visible text is the exception: it lives in `lib/l10n/app_en.arb` (source) and `lib/l10n/app_es.arb` (neutral Latin American Spanish) and is read through `context.l10n`; never hardcode UI strings in widgets, and add every new key to both files. The maintainer talks to you in Spanish; reply in the language of their message, but never put Spanish or slang into files unless explicitly asked.
- **Commits:** Conventional Commits. **Never add `Co-Authored-By` or any AI attribution** to commits or PR text (the maintainer's global rule overrides tool defaults).
- **Branches:** `feat/...`, `fix/...`, `docs/...`. Keep commits to one reviewable unit with its tests and docs; about 400 authored changed lines is a planning guide, never a reason to delete tests, comments or blank lines.
- **Land work through pull requests into `main`** (CI runs `flutter analyze` and `flutter test`). Push branches when asked; open or merge a pull request only when the owner asks.
- **Formatting and lint:** `dart format` and `flutter analyze` must be clean before you report done.
- **Theme:** use `AppColors` and `AppTheme` tokens (dark-first: ink `#0B0B0C`, cream `#F2E6CF`, ink red `#BF2D28`, blossom `#F2A0B0`, kraft `#C9A27A`). No hardcoded colors in widgets. Status colors: blossom within target, kraft below, light ink red above.

## Privacy: this repository is public

Never commit body weight, real nutrition targets, meal history, backups, `*.db`, `*.sqlite`, `local_seed.json` or an `exports/` folder (all gitignored). The repository carries only generic example defaults. Backups contain personal data and are unencrypted.

## Testing

303 tests; mirror `lib/` under `test/`. Use in-memory `AppDatabase(NativeDatabase.memory())` and the helpers in `test/helpers/`. Hard-won rules:

- Widget tests that mount drift streams must unmount the tree **inside the test body** (`await tester.pumpWidget(const SizedBox()); await tester.pump(const Duration(milliseconds: 10));`).
- Never `await` a drift stream (`.first`) inside `testWidgets`; use `select(...).get()` or DAO `load*` methods.
- Helper files under `test/` must not end in `_test.dart`.
- If `flutter test` fails on `sqlite3.dll`, run `taskkill //F //IM flutter_tester.exe`.
- Riverpod 3: use `NotifierProvider` (no `StateProvider`); `Override` is exported from `package:flutter_riverpod/misc.dart`.
- Fixed dates in tests: 2026-10-05 is a Monday.

More in [docs/development-guide.md](docs/development-guide.md).

## Where things live

| Topic | Files |
|-------|-------|
| Engine: targets, carbs, meal check, progress | `lib/features/nutrition_targets/domain/nutrition_engine.dart`, `nutrition_plan.dart` |
| Shared value objects | `lib/core/nutrition/nutrients.dart`, `range.dart` |
| Yield and recipe math | `lib/features/recipes/domain/yield_calculator.dart`, `recipe_nutrition.dart`, `energy_check.dart` |
| Database | `lib/core/database/tables.dart`, `app_database.dart`, `database_provider.dart` |
| DAOs | `lib/features/*/data/*_dao.dart` |
| Day summary and composer helpers | `lib/features/meal_log/domain/` |
| Planner and shopping list | `lib/features/batch_planner/domain/batch_planner.dart`, `shopping_list.dart` |
| Backup | `lib/features/backup/` |
| App shell and tabs | `lib/app_shell.dart` (Today, Recipes, Pantry, Plan, Settings) |
| Theme | `lib/core/theme/` |

## Known pitfalls and open items

- **Product decision (owner-confirmed 2026-11-26, "for now"):** Milestone 1 lowered the rest-day carbohydrate floor to 245 g (`Range(245, 305)`), so derived rest-day carbs (about 251.25 g) are within target and raise no warning. The original specification said 270 to 305 g. The owner chose to keep 245 g as the current default; treat any further change as an owner decision.
- Single-value targets count as "within" at plus or minus 5%: an implementation assumption, not an owner decision.
- Not done yet: onboarding, light theme (the app is dark-only since pull request #11, which also added the duck logo, launcher icon and splash), release build and signing (CI exists but only analyzes and tests). Planner selection and shopping checklist persistence are implemented in Milestone 1 via `app_settings` (schema v3), merged in pull request #10.
- The file picker backup flow has only been tested through a fake gateway, never on a device.

## Review workflow used in this repo

The maintainer uses `gentle-ai` receipt-driven review. After a work-unit commit, run `gentle-ai review assess --cwd <repo> --agent <agent> --base-ref <last reviewed boundary> --committed-only --json` and follow the returned transition. When the start step returns a consent envelope (`gentle-ai.review-integration.consent/v3`), **relay it to the human in full and never answer it yourself**; run only the invocation matching their choice. Reviewed boundary today: T2 was reviewed; T3 to T9 were declined by the owner. Do not toggle review mode.

## Working agreements

- Read before you write; verify claims against code or a command, not memory.
- Prefer the smallest change that satisfies the request; keep unrelated files untouched and preserve other people's uncommitted work.
- Ask one question at a time, only for real product decisions.
- Report faithfully: say what you ran and what it printed, and call out anything skipped or failing.
- When behavior, schema or workflow changes, update the matching document under `docs/` in the same change.
