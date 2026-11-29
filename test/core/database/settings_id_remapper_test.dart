import 'dart:convert';

import 'package:anti_recipes/core/database/settings_id_remapper.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const recipes = {1: 'r-uuid-1', 2: 'r-uuid-2'};
  const ingredients = {10: 'i-uuid-10', 20: 'i-uuid-20'};
  const batchItems = {100: 'b-uuid-100', 200: 'b-uuid-200'};

  test('remaps active_plan_selection ids and drops missing targets', () {
    final input = jsonEncode({
      'from': '2026-10-05T00:00:00.000',
      'dayCount': 3,
      'recipeIds': {
        'proteinBase': 1,
        'carbBase': 999, // missing target -> drop
        'vegetable': 2,
      },
      'sideGramsPerMeal': {'vegetable': 150.0, 'sauce': 30.0},
      'fresh': [
        {'ingredientId': 10, 'gramsPerMeal': 120.0},
        {'ingredientId': 888, 'gramsPerMeal': 50.0}, // missing -> drop
        {'ingredientId': 20, 'gramsPerMeal': 75},
      ],
      'leftoverIds': [200, 777, 100],
    });

    final output = remapAppSettingValue(
      key: activePlanSelectionKey,
      value: input,
      recipeIds: recipes,
      ingredientIds: ingredients,
      batchItemIds: batchItems,
    );

    final parsed = jsonDecode(output) as Map<String, dynamic>;
    expect(parsed['from'], '2026-10-05T00:00:00.000');
    expect(parsed['dayCount'], 3);
    expect(parsed['sideGramsPerMeal'], {'vegetable': 150.0, 'sauce': 30.0});
    expect(parsed['recipeIds'], {
      'proteinBase': 'r-uuid-1',
      'vegetable': 'r-uuid-2',
    });
    expect(parsed['fresh'], [
      {'ingredientId': 'i-uuid-10', 'gramsPerMeal': 120.0},
      {'ingredientId': 'i-uuid-20', 'gramsPerMeal': 75},
    ]);
    expect(parsed['leftoverIds'], ['b-uuid-100', 'b-uuid-200']);
  });

  test('remaps shopping_checked_ids and drops missing targets', () {
    final output = remapAppSettingValue(
      key: shoppingCheckedIdsKey,
      value: '[20, 999, 10, 10]',
      recipeIds: recipes,
      ingredientIds: ingredients,
      batchItemIds: batchItems,
    );

    expect(jsonDecode(output), ['i-uuid-10', 'i-uuid-20']);
  });

  test('leaves unrelated keys and malformed JSON untouched', () {
    expect(
      remapAppSettingValue(
        key: 'app_locale',
        value: 'es',
        recipeIds: recipes,
        ingredientIds: ingredients,
        batchItemIds: batchItems,
      ),
      'es',
    );
    expect(
      remapAppSettingValue(
        key: activePlanSelectionKey,
        value: '{not valid json',
        recipeIds: recipes,
        ingredientIds: ingredients,
        batchItemIds: batchItems,
      ),
      '{not valid json',
    );
    expect(
      remapAppSettingValue(
        key: shoppingCheckedIdsKey,
        value: '{"not": "a list"}',
        recipeIds: recipes,
        ingredientIds: ingredients,
        batchItemIds: batchItems,
      ),
      '{"not": "a list"}',
    );
  });
}
