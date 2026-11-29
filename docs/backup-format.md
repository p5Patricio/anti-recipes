# Backup format

Settings > Backup exports the whole local database as one JSON file and can
replace it from such a file. This document describes the file.

> A backup is plain, unencrypted text. It contains personal data, including
> body weight when set, targets, recipes, meals and hydration. Never commit
> one to a public repository.

## Envelope

```json
{
  "format": "anti-recipes-backup",
  "version": 2,
  "schemaVersion": 4,
  "exportedAt": "2026-10-06T15:30:12.481Z",
  "data": {
    "user_profiles": [
      {
        "id": "0199b8d4-9e20-7000-a716-446655440000",
        "body_weight_kg": null,
        "protein_g_per_day": 160.0,
        "fat_g_per_day": 70.0,
        "meals_per_day": 3,
        "protein_per_meal_min": 50.0,
        "protein_per_meal_max": 55.0
      }
    ],
    "week_schedule_entries": [
      {
        "id": "0199b8d4-9e20-7001-80b4-00c04fd430c8",
        "weekday": 1,
        "day_type": "training"
      },
      {
        "id": "0199b8d4-9e20-7002-80b4-00c04fd430c8",
        "weekday": 7,
        "day_type": "rest"
      }
    ],
    "recipes": [
      {
        "id": "0199b8d4-9e21-7372-a567-0e02b2c3d479",
        "name": "Roast chicken",
        "kind": "proteinBase",
        "expected_yield_factor": 0.72,
        "notes": null,
        "created_at": "2026-10-01T09:00:00.000Z",
        "image_path": null
      }
    ],
    "meal_logs": [
      {
        "id": "0199b8d4-9e22-7bad-9bdd-2b0d7b3dcb6d",
        "date": "2026-10-05T03:00:00.000Z",
        "slot": 1,
        "day_type": "training"
      }
    ]
  }
}
```

(Abbreviated: a real file has every table listed below.)

| Field | Meaning |
|-------|---------|
| `format` | Always `anti-recipes-backup`. Anything else is rejected. |
| `version` | Version of this envelope layout. Currently `2` (exports v2; imports v1 and v2). |
| `schemaVersion` | Database schema version the data was exported from (currently `4`). |
| `exportedAt` | UTC timestamp of the export. |
| `data` | One array of rows per table. |

## Rows

- Keys are the SQL column names (`snake_case`), so renaming a Dart field does
  not change the format.
- Primary and foreign keys in format v2 are lowercase, time-ordered RFC 9562
  version 7 UUID strings (`id` on every table), so lexical `ORDER BY id`
  preserves insertion order. They are exported as-is so relations and ordering
  survive the round trip.
- Numbers are JSON numbers; booleans are `true` / `false`.
- Enums are stored by name: `day_type` is `training` or `rest`; `kind` is one
  of the `RecipeKind` names (`proteinBase`, `carbBase`, ...).
- Timestamps are UTC ISO 8601 strings with a trailing `Z`. Dates that mean a
  calendar day (`meal_logs.date`, `hydration_logs.date`, `day_logs.date`) are
  the local midnight of that day, stored as the matching UTC instant.
  Restoring on a device in a different time zone therefore keeps the same
  instants, which may fall on a neighboring calendar day there.
- `null` is allowed only where the column is nullable (for example
  `recipes.image_path` and `tools.image_path`).
- Rows appear in deterministic table-specific sort order defined in
  `backup_schema.dart` (always ending with `id`), never SQLite `rowid`.

## Tables

Listed in dependency order, which is also the insert order of an import
(deletes run in reverse). The list is defined in
`lib/features/backup/data/backup_schema.dart` and a test fails if a table of
the database is missing from it.

`user_profiles`, `day_type_target_rows`, `week_schedule_entries`,
`ingredients`, `tools`, `recipes`, `recipe_ingredients`, `recipe_steps`,
`recipe_tools`, `batch_sessions`, `batch_items`, `meal_logs`,
`meal_components`, `hydration_logs`, `day_logs` (since schema 2),
`app_settings` (since schema 3).

## Import rules

Import replaces everything: all current rows are deleted and the backup's
rows are inserted, in one transaction with foreign keys enforced. If anything
fails, the transaction is rolled back and the database is left exactly as it
was. The app asks for confirmation, showing the row counts of the file, before
it erases anything.

### Importing v1 backups (integer ids)

Format v1 backups (exported from schema versions 1 to 3 with integer primary
keys and natural/composite keys) remain fully importable:

1. Every row in the 10 integer-PK tables receives a fresh time-ordered v7 UUID
   generated in ascending order of the old integer `id` (so `ORDER BY id`
   reproduces the v1 order), and every foreign key column referencing it is
   rewritten consistently to that UUID.
2. Every row in the 2 composite-key join tables (`recipe_ingredients`,
   `recipe_tools`) and 4 natural-key tables (`day_type_target_rows`,
   `week_schedule_entries`, `day_logs`, `app_settings`) receives a fresh
   surrogate v7 UUID `id` generated in deterministic ascending order of its old
   key.
3. Integer ids embedded in `app_settings` JSON values
   (`active_plan_selection` and `shopping_checked_ids`) are remapped to the
   corresponding new UUIDs; entries whose target row does not exist are
   dropped.
4. Omitted nullable columns added in schema v4 (`recipes.image_path`,
   `tools.image_path`) load as `null`.
5. Tables introduced after the backup's `schemaVersion` (`day_logs` in schema
   1, `app_settings` in schema 1 or 2) may be omitted and load as empty.

### Rejections

A file is rejected with a readable message when:

- it is not valid JSON, or `format` is not `anti-recipes-backup`;
- `version` is newer than the app understands, or `schemaVersion` is newer
  than the app's database;
- a required table is missing, an unknown table or column appears, or a value
  has the wrong type, an unknown enum name or an unparsable date;
- a row is missing its required primary key `id` (in v2, or in integer-PK
  tables of v1);
- a row breaks a database rule (foreign key, unique key, check constraint).

## Versioning policy

- `version` changes only when the envelope itself changes incompatibly (v1 to
  v2 changed primary and foreign key columns from integer/natural keys to text
  UUIDs). The app imports every version up to the one it knows.
- `schemaVersion` follows the database. Adding a table or a column with a
  default or nullable type bumps it; the app still imports older backups:
  - a table introduced after the backup's `schemaVersion` may be absent and
    loads as empty (for example `day_logs` in a schema 1 backup);
  - a nullable column or column with a default may be absent from rows and
    gets `null` or its default.
- A backup from a newer app than the one importing it is refused, with a
  message asking to update the app.
- Removing or retyping a column is a breaking change: it requires a
  `version` bump and an upgrade step in the importer.
