import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/database_provider.dart';
import '../../../core/database/date_utils.dart';
import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/number_fields.dart';
import '../../recipes/presentation/recipes_providers.dart';
import '../data/inventory_dao.dart';
import '../domain/yield_deviation.dart';
import 'localized_dates.dart';
import 'widgets/recipe_picker_sheet.dart';

/// Highest yield factor the recipe editor accepts; mirrors its validation.
const double _maxYieldFactor = 3;

/// A recipe to add to the batch right away, with the raw weight to cook.
class BatchPrefillItem {
  const BatchPrefillItem({required this.recipeId, required this.rawTotalG});

  final String recipeId;
  final double rawTotalG;
}

class _ItemState {
  _ItemState(this.summary, {double? rawTotalG})
    : raw = TextEditingController(
        text: formatNumber(rawTotalG ?? summary.nutrition.rawTotalG),
      ),
      cooked = TextEditingController();

  final RecipeSummary summary;
  final TextEditingController raw;
  final TextEditingController cooked;
  bool updateYield = false;

  double? get measuredYield => measuredYieldFactor(
    rawG: parseNumber(raw.text) ?? 0,
    cookedG: parseNumber(cooked.text) ?? 0,
  );

  double get expectedYield => summary.recipe.expectedYieldFactor;

  bool get deviates {
    final measured = measuredYield;
    return measured != null &&
        yieldDeviates(measured: measured, expected: expectedYield);
  }

  /// A measured yield outside the editor's valid range is never written back.
  bool get canUpdateRecipe => deviates && measuredYield! <= _maxYieldFactor;
}

/// Records a cooking session: dates covered and the batch items produced.
///
/// A plan can open it prefilled ([prefillItems], [coversFrom], [coversTo]) so
/// only the measured cooked weights remain to be entered.
class LogBatchScreen extends ConsumerStatefulWidget {
  const LogBatchScreen({
    super.key,
    this.prefillItems = const [],
    this.coversFrom,
    this.coversTo,
  });

  final List<BatchPrefillItem> prefillItems;
  final DateTime? coversFrom;
  final DateTime? coversTo;

  @override
  ConsumerState<LogBatchScreen> createState() => _LogBatchScreenState();
}

class _LogBatchScreenState extends ConsumerState<LogBatchScreen> {
  final _formKey = GlobalKey<FormState>();
  final _items = <_ItemState>[];

  /// Removed rows keep their controllers until dispose: their widgets are
  /// still mounted for one more frame.
  final _retired = <TextEditingController>[];

  late DateTime _cookedOn;
  late DateTime _coversFrom;
  late DateTime _coversTo;
  bool _itemsError = false;

  /// Prefilled items waiting for the recipe list to load.
  late List<BatchPrefillItem>? _pendingPrefill = widget.prefillItems.isEmpty
      ? null
      : widget.prefillItems;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    _cookedOn = today;
    _coversFrom = widget.coversFrom == null
        ? today
        : dateOnly(widget.coversFrom!);
    _coversTo = widget.coversTo == null
        ? _coversFrom.add(const Duration(days: 3))
        : dateOnly(widget.coversTo!);
  }

  /// Adds the prefilled items once their recipes are known; skips recipes
  /// that no longer exist.
  void _applyPrefill(List<RecipeSummary> summaries) {
    final pending = _pendingPrefill;
    if (pending == null) return;
    _pendingPrefill = null;
    for (final p in pending) {
      final summary = summaries
          .where((s) => s.recipe.id == p.recipeId)
          .firstOrNull;
      if (summary != null) {
        _items.add(_ItemState(summary, rawTotalG: p.rawTotalG));
      }
    }
  }

  @override
  void dispose() {
    for (final i in _items) {
      i.raw.dispose();
      i.cooked.dispose();
    }
    for (final c in _retired) {
      c.dispose();
    }
    super.dispose();
  }

  Future<DateTime?> _pickDate(DateTime initial) => showDatePicker(
    context: context,
    initialDate: initial,
    firstDate: DateTime(2020),
    lastDate: DateTime(2100),
  );

  Future<void> _addItem() async {
    final picked = await showModalBottomSheet<RecipeSummary>(
      context: context,
      isScrollControlled: true,
      builder: (_) => RecipePickerSheet(
        recipes: ref.read(recipeSummariesProvider).value ?? const [],
      ),
    );
    if (picked == null) return;
    setState(() {
      _items.add(_ItemState(picked));
      _itemsError = false;
    });
  }

  void _removeItem(int index) => setState(() {
    final removed = _items.removeAt(index);
    _retired.addAll([removed.raw, removed.cooked]);
  });

  bool get _datesValid => !_coversTo.isBefore(_coversFrom);

  Future<void> _save() async {
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    final l10n = context.l10n;
    final valid = _formKey.currentState!.validate();
    setState(() => _itemsError = _items.isEmpty);
    if (!valid || _items.isEmpty || !_datesValid) return;
    final db = ref.read(appDatabaseProvider);
    try {
      await db.transaction(() async {
        await db.inventoryDao.createBatch(
          cookedOn: _cookedOn,
          coversFrom: _coversFrom,
          coversTo: _coversTo,
          items: [
            for (final i in _items)
              BatchItemDraft(
                recipeId: i.summary.recipe.id,
                rawTotalG: parseNumber(i.raw.text)!,
                cookedTotalG: parseNumber(i.cooked.text)!,
              ),
          ],
        );
        for (final i in _items) {
          if (i.updateYield && i.canUpdateRecipe) {
            await db.recipesDao.updateExpectedYield(
              i.summary.recipe.id,
              i.measuredYield!,
            );
          }
        }
      });
      navigator.pop(true);
    } catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(l10n.pantrySaveError('$e'))),
      );
    }
  }

  Widget _dateTile(
    String key,
    String label,
    DateTime value,
    ValueChanged<DateTime> onPicked,
  ) => ListTile(
    key: Key(key),
    contentPadding: EdgeInsets.zero,
    leading: const Icon(Icons.event_outlined),
    title: Text(label),
    trailing: Text(localizedWeekdayDate(context, value)),
    onTap: () async {
      final picked = await _pickDate(value);
      if (picked != null) setState(() => onPicked(picked));
    },
  );

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final l10n = context.l10n;
    // Keeps the stream loaded so the picker sheet can read it synchronously.
    final summaries = ref.watch(recipeSummariesProvider).value;
    if (summaries != null) _applyPrefill(summaries);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.pantryLogBatch)),
      body: Form(
        key: _formKey,
        onChanged: () => setState(() {}),
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _dateTile(
                'pick-cooked-on',
                l10n.pantryCookedOn,
                _cookedOn,
                (d) => _cookedOn = d,
              ),
              _dateTile(
                'pick-covers-from',
                l10n.pantryCoversFrom,
                _coversFrom,
                (d) => _coversFrom = d,
              ),
              _dateTile(
                'pick-covers-to',
                l10n.pantryCoversTo,
                _coversTo,
                (d) => _coversTo = d,
              ),
              if (!_datesValid)
                Text(
                  l10n.pantryDatesError,
                  key: const Key('dates-error'),
                  style: text.bodySmall?.copyWith(color: AppColors.error),
                ),
              const SizedBox(height: 16),
              Text(l10n.pantryBatchItems, style: text.titleMedium),
              const SizedBox(height: 8),
              for (final (i, item) in _items.indexed)
                _ItemCard(
                  key: ObjectKey(item),
                  index: i,
                  item: item,
                  onRemove: () => _removeItem(i),
                  onUpdateYield: (v) => setState(() => item.updateYield = v),
                ),
              if (_itemsError)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text(
                    l10n.pantryAddAtLeastOne,
                    key: const Key('items-error'),
                    style: text.bodySmall?.copyWith(color: AppColors.error),
                  ),
                ),
              Align(
                alignment: Alignment.centerLeft,
                child: OutlinedButton.icon(
                  key: const Key('add-batch-item'),
                  onPressed: _addItem,
                  icon: const Icon(Icons.add),
                  label: Text(l10n.pantryAddRecipe),
                ),
              ),
              const SizedBox(height: 24),
              FilledButton(
                key: const Key('save-batch'),
                onPressed: _save,
                child: Text(l10n.pantrySaveBatch),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ItemCard extends StatelessWidget {
  const _ItemCard({
    super.key,
    required this.index,
    required this.item,
    required this.onRemove,
    required this.onUpdateYield,
  });

  final int index;
  final _ItemState item;
  final VoidCallback onRemove;
  final ValueChanged<bool> onUpdateYield;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final l10n = context.l10n;
    final measured = item.measuredYield;
    final expected = item.expectedYield;
    final expectedCooked =
        (parseNumber(item.raw.text) ?? item.summary.nutrition.rawTotalG) *
        expected;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    item.summary.recipe.name,
                    style: text.titleMedium,
                  ),
                ),
                IconButton(
                  key: Key('remove-batch-item-$index'),
                  tooltip: l10n.pantryRemove,
                  icon: const Icon(Icons.close),
                  onPressed: onRemove,
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: NumberField(
                    key: Key('batch-raw-$index'),
                    controller: item.raw,
                    label: l10n.pantryRawTotal,
                    suffix: 'g',
                    validator: numberValidator(positive: true),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: NumberField(
                    key: Key('batch-cooked-$index'),
                    controller: item.cooked,
                    label: l10n.pantryCookedTotal,
                    suffix: 'g',
                    validator: numberValidator(positive: true),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              measured == null
                  ? l10n.pantryYieldExpects(
                      expected.toStringAsFixed(2),
                      expectedCooked.round(),
                    )
                  : l10n.pantryYieldMeasured(
                      measured.toStringAsFixed(2),
                      expected.toStringAsFixed(2),
                    ),
              key: Key('yield-info-$index'),
              style: text.bodySmall,
            ),
            if (item.deviates) ...[
              const SizedBox(height: 4),
              Text(
                l10n.pantryYieldDeviation(
                  _deviationPercent(measured!, expected),
                ),
                key: Key('yield-note-$index'),
                style: text.bodySmall?.copyWith(color: AppColors.warning),
              ),
              if (item.canUpdateRecipe)
                SwitchListTile(
                  key: Key('update-yield-$index'),
                  contentPadding: EdgeInsets.zero,
                  title: Text(l10n.pantryUpdateYield),
                  value: item.updateYield,
                  onChanged: onUpdateYield,
                ),
            ],
          ],
        ),
      ),
    );
  }
}

int _deviationPercent(double measured, double expected) =>
    (yieldDeviation(measured: measured, expected: expected) * 100).round();
