import 'dart:convert';

/// Setting keys whose JSON values embed entity ids that must be remapped
/// when upgrading integer ids (schema v3 / backup v1) to UUID strings.
const activePlanSelectionKey = 'active_plan_selection';
const shoppingCheckedIdsKey = 'shopping_checked_ids';

/// Remaps integer entity ids embedded inside an `app_settings` row's [value]
/// for [key] to their corresponding UUID strings.
///
/// Entries whose target id does not exist in the corresponding lookup map are
/// dropped. Unrecognized keys and malformed JSON payloads are returned
/// unchanged so migration/import never fails on corrupt UI session state.
String remapAppSettingValue({
  required String key,
  required String value,
  required Map<int, String> recipeIds,
  required Map<int, String> ingredientIds,
  required Map<int, String> batchItemIds,
}) {
  if (key == activePlanSelectionKey) {
    return _remapPlanSelection(
      value,
      recipeIds: recipeIds,
      ingredientIds: ingredientIds,
      batchItemIds: batchItemIds,
    );
  }
  if (key == shoppingCheckedIdsKey) {
    return _remapShoppingChecked(value, ingredientIds: ingredientIds);
  }
  return value;
}

int? _wholeInt(Object? raw) {
  if (raw is int) return raw;
  if (raw is double && raw == raw.truncateToDouble()) return raw.toInt();
  return null;
}

String _remapPlanSelection(
  String raw, {
  required Map<int, String> recipeIds,
  required Map<int, String> ingredientIds,
  required Map<int, String> batchItemIds,
}) {
  final Object? decoded;
  try {
    decoded = jsonDecode(raw);
  } catch (_) {
    return raw;
  }
  if (decoded is! Map<String, dynamic>) return raw;

  final updated = Map<String, Object?>.of(decoded);

  final rawRecipes = decoded['recipeIds'];
  if (rawRecipes is Map) {
    final mapped = <String, String>{};
    for (final entry in rawRecipes.entries) {
      if (entry.key is! String) continue;
      final oldId = _wholeInt(entry.value);
      if (oldId == null) continue;
      final newId = recipeIds[oldId];
      if (newId != null) {
        mapped[entry.key as String] = newId;
      }
    }
    updated['recipeIds'] = mapped;
  }

  final rawFresh = decoded['fresh'];
  if (rawFresh is List) {
    final mapped = <Map<String, Object?>>[];
    for (final item in rawFresh) {
      if (item is! Map) continue;
      final oldId = _wholeInt(item['ingredientId']);
      if (oldId == null) continue;
      final newId = ingredientIds[oldId];
      if (newId == null) continue;
      final copy = Map<String, Object?>.of(item.cast<String, Object?>());
      copy['ingredientId'] = newId;
      mapped.add(copy);
    }
    updated['fresh'] = mapped;
  }

  final rawLeftovers = decoded['leftoverIds'];
  if (rawLeftovers is List) {
    final mapped = <String>{};
    for (final item in rawLeftovers) {
      final oldId = _wholeInt(item);
      if (oldId == null) continue;
      final newId = batchItemIds[oldId];
      if (newId != null) mapped.add(newId);
    }
    updated['leftoverIds'] = mapped.toList()..sort();
  }

  return jsonEncode(updated);
}

String _remapShoppingChecked(
  String raw, {
  required Map<int, String> ingredientIds,
}) {
  final Object? decoded;
  try {
    decoded = jsonDecode(raw);
  } catch (_) {
    return raw;
  }
  if (decoded is! List) return raw;

  final mapped = <String>{};
  for (final item in decoded) {
    final oldId = _wholeInt(item);
    if (oldId == null) continue;
    final newId = ingredientIds[oldId];
    if (newId != null) mapped.add(newId);
  }
  final sorted = mapped.toList()..sort();
  return jsonEncode(sorted);
}
