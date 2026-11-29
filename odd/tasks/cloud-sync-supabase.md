# Cloud sync with Supabase + PowerSync

Objective: store recipe and tool images and the database in the cloud while keeping the app offline-first. Stack: Flutter (unchanged) + drift on a PowerSync-managed SQLite + Supabase (Postgres, Storage, Auth). Delivery: one pull request per phase. Test runner: `flutter test`. Writers: Antigravity CLI agents (`agy`, Gemini 4 Neon as writer, Gemini 4 Hydrogen as reviewer), orchestrated and verified by the parent session.

## Specs

- S1: "poder almacenar imágenes de las diferentes recetas, los utensilios que se podrían llegar a necesitar en una opción en la nube".
- S2: "si me interesa bastante tener la base de datos en la nube también" (owner accepted Supabase instead of MongoDB on 2026-11-28: "Abierto a otros").
- S3: The app keeps working offline and syncs when online (assumption carried from the current local-first design).
- S4: No secrets or personal data in the public repository; only the Supabase public (anon) key may ship in the app, with row level security per user.
- S5: "para el desarrollo debes usar un equipo de agentes de antigravity con neón e hydrogen para evitar gastar límites de uso de claude".

## Tasks

- P0 Spike, local only (Supabase local + self-hosted PowerSync in Docker, one table): go/no-go. Route: delegated to agy Neon, reviewed by agy Hydrogen. Branch `spike/powersync-supabase`, throwaway. Status: done, GO (commit 3796aa5, report `spike/REPORT.md`).
- P1 Integer ids to UUID text ids on all 16 tables (surrogate `id` for the 2 composite-key join tables and the 4 natural-key tables), remap the int ids stored as JSON in `app_settings`, schema v4, local only, backup v2 (high risk: stored data). Reserve nullable image path columns on `recipes` and `tools`. Status: implemented on `feat/uuid-ids` (ready for review).
- P2 Supabase project: Postgres schema, constraints, RLS, Storage bucket, versioned SQL migrations.
- P3 Auth: login, logout, offline after login; call `disconnectAndClear()` on sign-out so no data leaks between accounts on a shared device. Add the Android `INTERNET` permission and verify a release APK build.
- P4 Sync: drift on PowerSync via drift_sqlite_async, sync streams per user (sync rules are deprecated), uploads through the Supabase client, constraints moved to DAOs and Postgres (high risk). Drift must not run `createAll()` on PowerSync views. Replace the 5 `insertOnConflictUpdate` call sites with select-then-update/insert (not `insertOrReplace`, which drops omitted columns) and the `ORDER BY rowid` in the backup codec. Multi-user uniqueness becomes `UNIQUE (owner_id, ...)` in Postgres.
- P5 First upload of existing local data: assign `owner_id` to pre-login rows on first sign-in and deduplicate seeded ingredients and tools (`seed_names.dart`) when a second device signs in.
- P6 Images: pick or take, compress, cache, upload to a Supabase Storage bucket with per-owner policies (created in P2), with a separate offline queue for binaries (PowerSync does not sync blobs).
- P7 Docs, privacy, QA checklist, decide the fate of the JSON backup.

New dependencies (to be confirmed by the owner when introduced): `supabase_flutter`, `powersync`, `drift_sqlite_async`, `image_picker`, an image compressor.

## Log

- L1 (2026-11-28): "Muy bien, ahora en lo que quisiera trabajar es en poder almacenar imágenes de las diferentes recetas, los utensilios que se podrían llegar a necesitar en una opción en la nube. De hecho, si me interesa bastante tener la base de datos en la nube también, utilizando MongoDB. Para eso sé que muy probablemente tengamos que migrar de lenguaje y framework el proyecto. Así que, por favor, investiga las mejores opciones que tenemos para Alcanzar estos objetivos."
- Research: no framework migration needed; MongoDB Atlas Device Sync reached end of life on 2025-09-30; Supabase + PowerSync chosen because the schema is relational and writes need no custom backend.
- L2 (2026-11-28): "Abierto a otros" (to MongoDB being optional). "Sí, armar plan".
- L3 (2026-11-28): "Muy bien, si hay que iniciar con las fases, para el desarrollo debes usar un equipo de agentes de antigravity con neón e hydrogen para evitar gastar límites de uso de claude." Owner then approved running agy agents autonomously (auto-approved tools) in isolated worktrees for a fully local P0: "Sí, arrancar".
- P0 result (2026-11-28): GO. Neon's report and Hydrogen's independent review agree; parent re-ran `flutter test` (289 passed, 1 live test skipped) and the constraint tests (6 passed). Confirmed: drift watch works over PowerSync, offline writes queue and upload, emulator works, client SQLite enforces only `id` uniqueness. Advisories folded into P1-P6 above; the live test is timing-sensitive on cold containers. Dependencies resolved: powersync 2.6.2, supabase_flutter 2.18.3, drift_sqlite_async 0.3.1.
- Known risk to verify in P0 (now confirmed): PowerSync requires text UUID ids and, client side, does not enforce foreign keys, cascades or unique constraints.
- P1 result (2026-11-28): Implemented on `feat/uuid-ids` (local only, zero new dependencies). Added `lib/core/ids/uuid.dart` (`Random.secure()` v4 UUID), schema v4 (`id TEXT PRIMARY KEY` on all 16 tables, UNIQUE preserved on old composite/natural keys, nullable `image_path` on `recipes` and `tools`), transactional v3 -> v4 migration with `app_settings` JSON remapping and `PRAGMA foreign_key_check`, String ids across all DAOs/domain/presentation (including replacing the 5 `insertOnConflictUpdate` sites with select-then-update/insert), and backup format v2 with v1 import and deterministic per-table `ORDER BY` (no `rowid`). Verified: `dart format lib test` (0 changed), `flutter analyze` (no issues), `flutter test` (296 passed).
- P1 review correction (2026-11-28): Addressed independent verifier NO-GO (blocker: `addHydration` timestamp bumping) and ordering advisories in one batch on `feat/uuid-ids`. Switched `lib/core/ids/uuid.dart` to monotonic RFC 9562 UUIDv7 (`newId`, `isValidUuidV7`, `UuidV7Generator` with `rand_a` counter + timestamp carry), assigned UUIDv7 ids in ascending old-id / deterministic natural-key order in `migration_v4.dart` and `backup_codec.dart` v1 import, reverted `MealLogDao.addHydration` to store `loggedAt ?? DateTime.now()` unmodified and `undoLastHydration` to `ORDER BY id DESC`, and added unit, DAO, migration, and shuffled v1 import ordering tests. Verified: `dart format lib test` (0 changed), `flutter analyze` (no issues), `flutter test` (303 passed).
- P1 verification (2026-11-28): Hydrogen first review NO-GO (hydration timestamps were bumped; UUIDv4 broke insertion order); one correction batch a388f82 switched to monotonic UUIDv7 assigned in old-id order and restored addHydration; bounded recheck GO with byte-identical differential facts (v3 migration, v1 and v2 backups) versus origin/main. Parent re-ran flutter test (303 passed) and migrated the real v3 database on the emulator: user_version 4, foreign_key_check empty, every table same row count with valid UUIDv7 ids, ingredient and tool order preserved, Spanish locale kept. Native review assessed high risk (item 1); owner declined review for this candidate.
