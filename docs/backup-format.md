# Backup format (v3)

**Settings > Backup** exports the local SQLite database as a single JSON file (`anti-recipes-backup-YYYY-MM-DD-HHmm.json`), and **Settings > Cloud** exposes the same format through `GET /export` on the local backend. Both local and cloud exports can be restored through **Restore from JSON**.

> A backup is plain, unencrypted JSON. It contains personal data, including body weight when set, targets, recipes, meals, hydration, and local photo file paths. Never commit one to a public repository.

## Envelope (version 3)

```json
{
  "format": "anti-recipes-backup",
  "version": 3,
  "exportedAt": "2026-10-06T15:30:12.481Z",
  "tables": {
    "userProfiles": [
      {
        "id": "019a0000-0000-7000-8000-000000000001",
        "updatedAt": 1759764612481,
        "deletedAt": null,
        "bodyWeightKg": null,
        "proteinGPerDay": 160,
        "fatGPerDay": 70,
        "mealsPerDay": 3,
        "proteinPerMealMin": 50,
        "proteinPerMealMax": 55
      }
    ],
    "weekSchedule": [
      {
        "id": "019a0000-0000-7000-8000-000000000002",
        "updatedAt": 1759764612481,
        "deletedAt": null,
        "weekday": 1,
        "dayType": "training"
      }
    ],
    "recipes": [
      {
        "id": "019a0000-0000-7000-8000-000000000003",
        "updatedAt": 1759764612481,
        "deletedAt": null,
        "name": "Roast chicken",
        "kind": "proteinBase",
        "expectedYieldFactor": 0.72,
        "notes": null,
        "imagePath": null,
        "createdAt": "2026-10-01T09:00:00.000Z"
      }
    ],
    "mealLogs": [
      {
        "id": "019a0000-0000-7000-8000-000000000004",
        "updatedAt": 1759764612481,
        "deletedAt": null,
        "date": "2026-10-05",
        "slot": 1,
        "dayType": "training"
      }
    ]
  }
}
```

(Abbreviated: a real file includes every table listed below.)

| Field | Meaning |
|-------|---------|
| `format` | Always `"anti-recipes-backup"`. Anything else returns `wrongFormat`. |
| `version` | Envelope version. Current exports use `3`. Importer also accepts `1` and `2` (legacy Flutter backups). |
| `exportedAt` | ISO 8601 UTC timestamp of the export. |
| `tables` | Object mapping every entity name (`camelCase`) to its array of rows, including soft-deleted tombstones (`deletedAt !== null`). |

## Common row fields

Every entity row in Backup v3 uses `camelCase` keys validated by strict Zod schemas in `packages/shared/src/schema/entities.ts`:

- `id`: UUIDv7 string (primary key; also used as MongoDB `_id`).
- `updatedAt`: non-negative integer epoch milliseconds.
- `deletedAt`: non-negative integer epoch milliseconds when soft-deleted (tombstone), or `null` when active.

Additional format rules:

- Calendar-day fields (`batchSessions.cookedOn`, `coversFrom`, `coversTo`; `mealLogs.date`; `hydrationLogs.date`; `dayLogs.date`) are `YYYY-MM-DD` strings.
- Timestamp fields (`recipes.createdAt`, `hydrationLogs.loggedAt`) are ISO 8601 timestamps.
- Enums: `dayType` is `"training"` or `"rest"`; `kind` is one of `RECIPE_KINDS` (`"proteinBase"`, `"carbBase"`, `"sauce"`, `"vegetable"`, `"complete"`).
- `mealComponents` enforces that exactly one of `batchItemId` or `ingredientId` is non-null.
- `recipes.imagePath` and `tools.imagePath` hold local device URIs (nullable). Photos are not embedded in the JSON backup or uploaded to MongoDB.

## Tables (foreign-key order)

Defined as `ENTITY_NAMES` in `packages/shared/src/schema/entities.ts`:

1. `userProfiles`
2. `dayTypeTargets`
3. `weekSchedule`
4. `ingredients`
5. `tools`
6. `recipes`
7. `recipeIngredients`
8. `recipeSteps`
9. `recipeTools`
10. `batchSessions`
11. `batchItems`
12. `mealLogs`
13. `mealComponents`
14. `hydrationLogs`
15. `dayLogs`
16. `appSettings`

## Parsing and validation

`parseBackup(json, now, options)` in `packages/shared/src/backup/backupV3.ts` validates the entire document before any database write occurs and never throws. Error codes:

- `notJson`: invalid JSON syntax or non-object root.
- `wrongFormat`: `format` is not `"anti-recipes-backup"`.
- `unsupportedVersion`: `version` is not an integer in `1..3` (or a legacy backup has an unsupported `schemaVersion`).
- `invalidRow`: invalid `exportedAt`, missing or unknown table, or any row failing its strict Zod schema (includes table name, index, and field path in `detail`).

## Merge restore semantics

`importBackup(db, backup)` in `apps/mobile/src/db/backup.ts` **merges** rather than wipes the local database, inside a single SQLite transaction:

1. All incoming rows are validated with `ENTITY_SCHEMAS` before the transaction opens.
2. For each entity in `ENTITY_NAMES` order, `mergeRows(local, incoming)` selects an incoming row only when its `id` is absent locally or `incoming.updatedAt > local.updatedAt`.
3. Tombstones (`deletedAt !== null`) are treated like any other row: a newer tombstone deletes a live local row, and an older live incoming row never resurrects a newer local tombstone.
4. For entities with active natural-key uniqueness constraints (for example `ingredients.name`, `tools.name`, `dayLogs.date`, `mealLogs.(date, slot)`, `appSettings.key`), a conflicting active local row with a different `id` is soft-deleted only if the incoming row is newer; otherwise the newer local row is kept.
5. Every applied write routes through `write()` / `softDelete()`, so the outbox stays consistent.

If validation fails, nothing in SQLite changes and the user sees a localized message explaining the problem.

## Legacy Flutter backup import (v1 and v2)

`legacyToV3(doc, now, options)` in `packages/shared/src/backup/legacyImport.ts` converts older Flutter backups (`version: 1` or `2`, `data` envelope, `snake_case` tables, integer IDs, `schemaVersion` 1 to 3) into validated Backup v3:

- Maps legacy table names to `ENTITY_NAMES` (e.g. `user_profiles` -> `userProfiles`, `day_type_target_rows` -> `dayTypeTargets`, `week_schedule_entries` -> `weekSchedule`). Tables introduced after the legacy file's `schemaVersion` (`day_logs` in v2, `app_settings` in v3) default to empty arrays when absent.
- Assigns new UUIDv7 IDs in ascending old integer ID order per table so ordering is preserved.
- Remaps all foreign keys across tables (`recipe_id`, `ingredient_id`, `tool_id`, `batch_session_id`, `batch_item_id`, `meal_log_id`).
- Remaps legacy integer IDs embedded inside `app_settings` JSON values for `shopping_checked_ids` and `active_plan_selection` (`recipeIds`, `fresh`, `leftoverIds`).
- Converts ISO timestamp date fields (`cooked_on`, `covers_from`, `covers_to`, `date`) to `YYYY-MM-DD` strings in the device's local timezone (injectable via `timeZoneOffsetMinutes` for tests).
- Sets `updatedAt = now`, `deletedAt = null`, and `imagePath = null` on recipes and tools.

Note: legacy backups stored day-level dates as UTC instants matching local midnight, so restoring a legacy backup in a different timezone can shift those dates by one calendar day.

## Server export

`GET /export` on `apps/server` (requires `Authorization: Bearer <API_TOKEN>`) returns a Backup v3 JSON document containing all documents from every MongoDB collection, including tombstones, with `Content-Disposition: attachment; filename="anti-recipes-<YYYY-MM-DD>.json"`.
