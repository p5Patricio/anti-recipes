# Cloud sync with Supabase + PowerSync

Objective: store recipe and tool images and the database in the cloud while keeping the app offline-first. Stack: Flutter (unchanged) + drift on a PowerSync-managed SQLite + Supabase (Postgres, Storage, Auth). Delivery: one pull request per phase. Test runner: `flutter test`. Writers: Antigravity CLI agents (`agy`, Gemini 4 Neon as writer, Gemini 4 Hydrogen as reviewer), orchestrated and verified by the parent session.

## Specs

- S1: "poder almacenar imágenes de las diferentes recetas, los utensilios que se podrían llegar a necesitar en una opción en la nube".
- S2: "si me interesa bastante tener la base de datos en la nube también" (owner accepted Supabase instead of MongoDB on 2026-11-28: "Abierto a otros").
- S3: The app keeps working offline and syncs when online (assumption carried from the current local-first design).
- S4: No secrets or personal data in the public repository; only the Supabase public (anon) key may ship in the app, with row level security per user.
- S5: "para el desarrollo debes usar un equipo de agentes de antigravity con neón e hydrogen para evitar gastar límites de uso de claude".

## Tasks

- P0 Spike, local only (Supabase local + self-hosted PowerSync in Docker, one table): go/no-go. Route: delegated to agy Neon, reviewed by agy Hydrogen. Branch `spike/powersync-supabase`, throwaway.
- P1 Integer ids to UUID text ids, schema v4, local only, backup v2 (high risk: stored data).
- P2 Supabase project: Postgres schema, constraints, RLS, Storage bucket, versioned SQL migrations.
- P3 Auth: login, logout, offline after login.
- P4 Sync: drift on PowerSync via drift_sqlite_async, sync rules per user, uploads through the Supabase client, constraints moved to DAOs and Postgres (high risk).
- P5 First upload of existing local data.
- P6 Images: pick or take, compress, cache, upload to Storage, offline queue.
- P7 Docs, privacy, QA checklist, decide the fate of the JSON backup.

New dependencies (to be confirmed by the owner when introduced): `supabase_flutter`, `powersync`, `drift_sqlite_async`, `image_picker`, an image compressor.

## Log

- L1 (2026-11-28): "Muy bien, ahora en lo que quisiera trabajar es en poder almacenar imágenes de las diferentes recetas, los utensilios que se podrían llegar a necesitar en una opción en la nube. De hecho, si me interesa bastante tener la base de datos en la nube también, utilizando MongoDB. Para eso sé que muy probablemente tengamos que migrar de lenguaje y framework el proyecto. Así que, por favor, investiga las mejores opciones que tenemos para Alcanzar estos objetivos."
- Research: no framework migration needed; MongoDB Atlas Device Sync reached end of life on 2025-09-30; Supabase + PowerSync chosen because the schema is relational and writes need no custom backend.
- L2 (2026-11-28): "Abierto a otros" (to MongoDB being optional). "Sí, armar plan".
- L3 (2026-11-28): "Muy bien, si hay que iniciar con las fases, para el desarrollo debes usar un equipo de agentes de antigravity con neón e hydrogen para evitar gastar límites de uso de claude." Owner then approved running agy agents autonomously (auto-approved tools) in isolated worktrees for a fully local P0: "Sí, arrancar".
- Known risk to verify in P0: PowerSync requires text UUID ids and, client side, does not enforce foreign keys, cascades or unique constraints.
