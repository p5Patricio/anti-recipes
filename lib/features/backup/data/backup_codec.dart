import 'dart:convert';

import 'package:drift/drift.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/settings_id_remapper.dart';
import '../../../core/ids/uuid.dart';
import '../domain/backup_document.dart';
import '../domain/backup_exception.dart';
import 'backup_schema.dart';

/// Tables that used integer primary keys in backup format v1 (schema v1..v3).
const _v1IntPkTables = <String>{
  'user_profiles',
  'ingredients',
  'tools',
  'recipes',
  'recipe_steps',
  'batch_sessions',
  'batch_items',
  'meal_logs',
  'meal_components',
  'hydration_logs',
};

/// Foreign-key columns to remap from integer ids to UUIDs when importing a v1
/// backup. Each entry is `(columnName, parentTableName, nullable)`.
const _v1ForeignKeys =
    <String, List<({String column, String parent, bool nullable})>>{
      'recipe_ingredients': [
        (column: 'recipe_id', parent: 'recipes', nullable: false),
        (column: 'ingredient_id', parent: 'ingredients', nullable: false),
      ],
      'recipe_steps': [
        (column: 'recipe_id', parent: 'recipes', nullable: false),
        (column: 'tool_id', parent: 'tools', nullable: true),
      ],
      'recipe_tools': [
        (column: 'recipe_id', parent: 'recipes', nullable: false),
        (column: 'tool_id', parent: 'tools', nullable: false),
      ],
      'batch_items': [
        (column: 'batch_session_id', parent: 'batch_sessions', nullable: false),
        (column: 'recipe_id', parent: 'recipes', nullable: false),
      ],
      'meal_components': [
        (column: 'meal_log_id', parent: 'meal_logs', nullable: false),
        (column: 'batch_item_id', parent: 'batch_items', nullable: true),
        (column: 'ingredient_id', parent: 'ingredients', nullable: true),
      ],
    };

/// Turns the whole database into a [BackupDocument] and back.
///
/// Serialization is table-driven from drift's column metadata, so a column
/// added to an existing table is exported automatically. A new table must be
/// listed in `backupTables`; the constructor throws until it is.
class BackupCodec {
  BackupCodec(this._db, {List<BackupTableSpec> specs = backupTables})
    : specs = List.unmodifiable(specs),
      _tables = _bind(_db, specs);

  final AppDatabase _db;
  final List<BackupTableSpec> specs;
  final Map<String, TableInfo<Table, dynamic>> _tables;

  static Map<String, TableInfo<Table, dynamic>> _bind(
    AppDatabase db,
    List<BackupTableSpec> specs,
  ) {
    final actual = {for (final t in db.allTables) t.actualTableName: t};
    final listed = specs.map((s) => s.name).toSet();
    final missing = actual.keys.where((n) => !listed.contains(n)).toList();
    final unknown = listed.where((n) => !actual.containsKey(n)).toList();
    if (missing.isNotEmpty ||
        unknown.isNotEmpty ||
        listed.length != specs.length) {
      throw StateError(
        'Backup schema is out of sync with the database. '
        'Tables missing from the backup: $missing. '
        'Backup tables that do not exist: $unknown.',
      );
    }
    return {for (final s in specs) s.name: actual[s.name]!};
  }

  /// The drift table behind a spec.
  TableInfo<Table, dynamic> tableFor(BackupTableSpec spec) =>
      _tables[spec.name]!;

  // Export

  /// Reads every table in one transaction so the document is a consistent
  /// snapshot.
  Future<BackupDocument> dump({DateTime? now}) => _db.transaction(() async {
    final tables = <String, List<Map<String, Object?>>>{};
    for (final spec in specs) {
      final table = tableFor(spec);
      final rows = await _db
          .customSelect('SELECT * FROM "${spec.name}" ORDER BY ${spec.orderBy}')
          .get();
      tables[spec.name] = [
        for (final row in rows)
          {for (final c in table.$columns) c.$name: _readCell(row, c)},
      ];
    }
    return BackupDocument(
      schemaVersion: _db.schemaVersion,
      exportedAt: (now ?? DateTime.now()).toUtc(),
      tables: tables,
    );
  });

  Object? _readCell(QueryRow row, GeneratedColumn<Object> column) {
    final name = column.$name;
    final type = column.type;
    if (type == DriftSqlType.dateTime) {
      return row.readNullable<DateTime>(name)?.toUtc().toIso8601String();
    }
    if (type == DriftSqlType.bool) return row.readNullable<bool>(name);
    if (type == DriftSqlType.string) return row.readNullable<String>(name);
    if (type == DriftSqlType.int) return row.readNullable<int>(name);
    if (type == DriftSqlType.double) return row.readNullable<double>(name);
    throw StateError(
      'Column ${column.tableName}.$name has a type the backup cannot '
      'serialize: $type',
    );
  }

  // Import

  /// Parses and validates [json]. Throws [BackupException] with a message
  /// fit for the user; nothing is written to the database.
  ///
  /// Format v1 backups (integer ids) are transparently upgraded in memory to
  /// fresh UUID strings across all tables and `app_settings` JSON values.
  BackupDocument decode(String json) {
    final Object? root;
    try {
      root = jsonDecode(json);
    } on FormatException catch (e) {
      throw BackupException(BackupFailure.notValidJson, cause: e);
    }
    if (root is! Map<String, dynamic> ||
        root['format'] != BackupDocument.formatName) {
      throw const BackupException(BackupFailure.notABackup);
    }
    final version = _requireInt(root, 'version');
    if (version < 1) {
      throw BackupException(
        BackupFailure.invalidFormatVersion,
        version: version,
      );
    }
    if (version > BackupDocument.formatVersion) {
      throw BackupException(
        BackupFailure.newerFormatVersion,
        version: version,
        supportedVersion: BackupDocument.formatVersion,
      );
    }
    final schemaVersion = _requireInt(root, 'schemaVersion');
    if (schemaVersion < 1) {
      throw BackupException(
        BackupFailure.invalidSchemaVersion,
        version: schemaVersion,
      );
    }
    if (schemaVersion > _db.schemaVersion) {
      throw BackupException(
        BackupFailure.newerSchemaVersion,
        version: schemaVersion,
        supportedVersion: _db.schemaVersion,
      );
    }
    final exportedRaw = root['exportedAt'];
    final exportedAt = exportedRaw is String
        ? DateTime.tryParse(exportedRaw)
        : null;
    if (exportedAt == null) {
      throw const BackupException(BackupFailure.noExportDate);
    }
    final data = root['data'];
    if (data is! Map<String, dynamic>) {
      throw const BackupException(BackupFailure.noDataSection);
    }

    final known = specs.map((s) => s.name).toSet();
    for (final key in data.keys) {
      if (!known.contains(key)) {
        throw BackupException(BackupFailure.unknownTable, table: key);
      }
    }

    final rawTables = <String, List<Map<String, Object?>>>{};
    for (final spec in specs) {
      final raw = data[spec.name];
      if (raw == null) {
        if (spec.since > schemaVersion) {
          rawTables[spec.name] = const [];
          continue;
        }
        throw BackupException(BackupFailure.missingTable, table: spec.name);
      }
      if (raw is! List) {
        throw BackupException(BackupFailure.tableNotList, table: spec.name);
      }
      final rows = <Map<String, Object?>>[];
      for (var i = 0; i < raw.length; i++) {
        final row = raw[i];
        if (row is! Map<String, dynamic>) {
          throw BackupException(
            BackupFailure.rowNotObject,
            table: spec.name,
            row: i + 1,
          );
        }
        rows.add(Map<String, Object?>.of(row));
      }
      rawTables[spec.name] = rows;
    }

    final tables = version == 1 ? _upgradeV1Tables(rawTables) : rawTables;

    // Validate every cell now so a bad file is rejected before any write.
    for (final spec in specs) {
      final rows = tables[spec.name]!;
      for (var i = 0; i < rows.length; i++) {
        insertValues(spec, rows[i], i);
      }
    }

    return BackupDocument(
      version: version,
      schemaVersion: schemaVersion,
      exportedAt: exportedAt.toUtc(),
      tables: tables,
    );
  }

  /// Converts a format v1 backup (integer / composite / natural keys) into
  /// v2-compatible rows with fresh UUID primary keys, rewritten foreign keys,
  /// and remapped `app_settings` values.
  Map<String, List<Map<String, Object?>>> _upgradeV1Tables(
    Map<String, List<Map<String, Object?>>> rawTables,
  ) {
    final idMaps = <String, Map<int, String>>{
      for (final t in _v1IntPkTables) t: <int, String>{},
    };

    // Pass 1: assign monotonic UUIDv7s for every integer-PK table in ascending
    // order of the old integer id so ORDER BY id reproduces the v1 order.
    // Duplicate old ids deliberately reuse the same UUID so SQLite still
    // rejects duplicates.
    for (final table in _v1IntPkTables) {
      final rows = rawTables[table] ?? const [];
      final distinctOldIds = <int>{};
      for (var i = 0; i < rows.length; i++) {
        final oldId = _parseV1IntId(
          rows[i]['id'],
          table: table,
          row: i + 1,
          column: 'id',
          nullable: false,
        )!;
        distinctOldIds.add(oldId);
      }
      final sortedOldIds = distinctOldIds.toList()..sort();
      final map = idMaps[table]!;
      for (final oldId in sortedOldIds) {
        map[oldId] = newId();
      }
    }

    // Track unmapped dangling FKs consistently so SQLite rejects them cleanly
    // with a FOREIGN KEY violation during the atomic restore.
    final danglingFks = <String, Map<int, String>>{};
    String resolveFk(String parentTable, int oldId) {
      final parentMap = idMaps[parentTable]!;
      final existing = parentMap[oldId];
      if (existing != null) return existing;
      return danglingFks
          .putIfAbsent(parentTable, () => <int, String>{})
          .putIfAbsent(oldId, newId);
    }

    // Pass 2: rewrite rows with UUID primary keys, UUID FKs, and remapped settings.
    final upgraded = <String, List<Map<String, Object?>>>{};
    for (final spec in specs) {
      final table = spec.name;
      final rows = rawTables[table] ?? const [];
      final fkSpecs = _v1ForeignKeys[table] ?? const [];
      final outRows = <Map<String, Object?>>[];

      // For natural/composite-key tables, assign surrogate UUIDv7s in
      // deterministic ascending order of the old key.
      Map<int, String>? surrogateIds;
      if (!_v1IntPkTables.contains(table)) {
        surrogateIds = <int, String>{};
        for (final idx in _sortedIndicesForV1Key(table, rows)) {
          if (!rows[idx].containsKey('id')) {
            surrogateIds[idx] = newId();
          }
        }
      }

      for (var i = 0; i < rows.length; i++) {
        final copy = Map<String, Object?>.of(rows[i]);

        if (_v1IntPkTables.contains(table)) {
          final oldId = _parseV1IntId(
            copy['id'],
            table: table,
            row: i + 1,
            column: 'id',
            nullable: false,
          )!;
          copy['id'] = idMaps[table]![oldId]!;
        } else if (surrogateIds!.containsKey(i)) {
          copy['id'] = surrogateIds[i]!;
        }

        for (final fk in fkSpecs) {
          final oldFk = _parseV1IntId(
            copy[fk.column],
            table: table,
            row: i + 1,
            column: fk.column,
            nullable: fk.nullable,
          );
          if (oldFk != null) {
            copy[fk.column] = resolveFk(fk.parent, oldFk);
          }
        }

        if (table == 'app_settings') {
          final key = copy['key'];
          final value = copy['value'];
          if (key is String && value is String) {
            copy['value'] = remapAppSettingValue(
              key: key,
              value: value,
              recipeIds: idMaps['recipes']!,
              ingredientIds: idMaps['ingredients']!,
              batchItemIds: idMaps['batch_items']!,
            );
          }
        }

        outRows.add(copy);
      }

      upgraded[table] = outRows;
    }

    return upgraded;
  }

  List<int> _sortedIndicesForV1Key(
    String table,
    List<Map<String, Object?>> rows,
  ) {
    final indices = List<int>.generate(rows.length, (i) => i);
    indices.sort((a, b) {
      final cmp = _compareV1NaturalKey(table, rows[a], rows[b]);
      return cmp != 0 ? cmp : a.compareTo(b);
    });
    return indices;
  }

  int _compareV1NaturalKey(
    String table,
    Map<String, Object?> a,
    Map<String, Object?> b,
  ) {
    switch (table) {
      case 'day_type_target_rows':
        return _compareStrings(a['day_type'], b['day_type']);
      case 'week_schedule_entries':
        return _compareInts(a['weekday'], b['weekday']);
      case 'recipe_ingredients':
        final byRecipe = _compareInts(a['recipe_id'], b['recipe_id']);
        return byRecipe != 0
            ? byRecipe
            : _compareInts(a['ingredient_id'], b['ingredient_id']);
      case 'recipe_tools':
        final byRecipe = _compareInts(a['recipe_id'], b['recipe_id']);
        return byRecipe != 0
            ? byRecipe
            : _compareInts(a['tool_id'], b['tool_id']);
      case 'day_logs':
        return _compareDates(a['date'], b['date']);
      case 'app_settings':
        return _compareStrings(a['key'], b['key']);
      default:
        return 0;
    }
  }

  int _compareInts(Object? a, Object? b) {
    int? asInt(Object? v) {
      if (v is int) return v;
      if (v is double && v == v.truncateToDouble()) return v.toInt();
      return null;
    }

    final ia = asInt(a);
    final ib = asInt(b);
    if (ia != null && ib != null) return ia.compareTo(ib);
    if (ia != null) return -1;
    if (ib != null) return 1;
    return 0;
  }

  int _compareStrings(Object? a, Object? b) {
    final sa = a is String ? a : null;
    final sb = b is String ? b : null;
    if (sa != null && sb != null) return sa.compareTo(sb);
    if (sa != null) return -1;
    if (sb != null) return 1;
    return 0;
  }

  int _compareDates(Object? a, Object? b) {
    final da = a is String ? DateTime.tryParse(a)?.toUtc() : null;
    final db = b is String ? DateTime.tryParse(b)?.toUtc() : null;
    if (da != null && db != null) {
      return da.microsecondsSinceEpoch.compareTo(db.microsecondsSinceEpoch);
    }
    if (da != null) return -1;
    if (db != null) return 1;
    return _compareStrings(a, b);
  }

  int? _parseV1IntId(
    Object? raw, {
    required String table,
    required int row,
    required String column,
    required bool nullable,
  }) {
    if (raw == null) {
      if (nullable) return null;
      throw BackupException(
        BackupFailure.missingColumn,
        table: table,
        row: row,
        column: column,
      );
    }
    if (raw is int) return raw;
    if (raw is double && raw == raw.truncateToDouble()) return raw.toInt();
    throw BackupException(
      BackupFailure.mustBeWholeNumber,
      table: table,
      row: row,
      column: column,
    );
  }

  /// Typed column values for inserting [row] (the [index]-th of [spec]).
  Map<String, Expression> insertValues(
    BackupTableSpec spec,
    Map<String, Object?> row,
    int index,
  ) {
    final table = tableFor(spec);
    final columns = {for (final c in table.$columns) c.$name: c};
    for (final key in row.keys) {
      if (!columns.containsKey(key)) {
        throw BackupException(
          BackupFailure.unknownColumn,
          table: spec.name,
          row: index + 1,
          column: key,
        );
      }
    }
    final values = <String, Expression>{};
    for (final c in table.$columns) {
      final raw = row[c.$name];
      if (raw == null) {
        if (row.containsKey(c.$name) && c.$nullable) {
          values[c.$name] = const Constant<Object>(null);
        } else if (c.requiredDuringInsert || table.$primaryKey.contains(c)) {
          throw BackupException(
            BackupFailure.missingColumn,
            table: spec.name,
            row: index + 1,
            column: c.$name,
          );
        }
        // Otherwise the database default supplies it.
        continue;
      }
      values[c.$name] = _decodeCell(c, raw, spec.name, index + 1);
    }
    return values;
  }

  Expression<Object> _decodeCell(
    GeneratedColumn<Object> column,
    Object raw,
    String table,
    int row,
  ) {
    BackupException bad(BackupFailure failure) =>
        BackupException(failure, table: table, row: row, column: column.$name);
    final type = column.type;
    if (type == DriftSqlType.dateTime) {
      final parsed = raw is String ? DateTime.tryParse(raw) : null;
      if (parsed == null) throw bad(BackupFailure.mustBeDate);
      return Variable<DateTime>(parsed);
    }
    if (type == DriftSqlType.bool) {
      if (raw is! bool) throw bad(BackupFailure.mustBeBool);
      return Variable<bool>(raw);
    }
    if (type == DriftSqlType.string) {
      if (raw is! String) throw bad(BackupFailure.mustBeText);
      if (column is GeneratedColumnWithTypeConverter) {
        try {
          column.converter.fromSql(raw);
        } catch (_) {
          throw BackupException(
            BackupFailure.unknownValue,
            table: table,
            row: row,
            column: column.$name,
            value: raw.toString(),
          );
        }
      }
      return Variable<String>(raw);
    }
    if (type == DriftSqlType.int) {
      if (raw is int) return Variable<int>(raw);
      if (raw is double && raw == raw.truncateToDouble()) {
        return Variable<int>(raw.toInt());
      }
      throw bad(BackupFailure.mustBeWholeNumber);
    }
    if (type == DriftSqlType.double) {
      if (raw is! num) throw bad(BackupFailure.mustBeNumber);
      return Variable<double>(raw.toDouble());
    }
    throw StateError(
      'Unsupported column type $type for $table.${column.$name}',
    );
  }

  int _requireInt(Map<String, dynamic> root, String key) {
    final v = root[key];
    if (v is! int) {
      throw BackupException(BackupFailure.missingEnvelopeField, field: key);
    }
    return v;
  }
}
