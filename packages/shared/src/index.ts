export { isValidUuidV7, newId } from './ids/uuid';

export {
  DAY_TYPES,
  WEEKDAYS,
  addIsoDays,
  isoWeekday,
  type DayType,
  type IsoDateString,
  type Weekday,
} from './domain/nutrition/dayType';
export {
  KCAL_PER_GRAM_CARBS,
  KCAL_PER_GRAM_FAT,
  KCAL_PER_GRAM_PROTEIN,
  ZERO_NUTRIENTS,
  addNutrients,
  createNutrients,
  deriveCarbs,
  kcalFromMacros,
  nutrientsFromPer100g,
  scaleNutrients,
  sumNutrients,
  type Nutrients,
} from './domain/nutrition/nutrients';
export {
  checkMeal,
  progress,
  targetsFor,
  weeklyAverageKcal,
  type DailyTargets,
  type DayProgress,
  type DayProgressInput,
  type MealCheck,
  type TargetWarning,
} from './domain/nutrition/nutritionEngine';
export {
  createNutritionPlan,
  createWeekSchedule,
  dayTypeFor,
  derivedCarbsG,
  exampleNutritionPlan,
  exampleWeekSchedule,
  targetsForDayType,
  type DayTypeTargets,
  type NutritionPlan,
  type NutritionPlanInput,
  type WeekSchedule,
} from './domain/nutrition/nutritionPlan';
export {
  SINGLE_TARGET_TOLERANCE,
  createRange,
  rangeClamp,
  rangeContains,
  rangeMidpoint,
  rangeStatus,
  singleTargetStatus,
  type Range,
  type TargetStatus,
} from './domain/nutrition/range';

export {
  YIELD_DEVIATION_THRESHOLD,
  measuredYieldFactor,
  yieldDeviates,
  yieldDeviation,
} from './domain/inventory/yieldDeviation';
export {
  ENERGY_TOLERANCE,
  kcalDeviatesFromMacros,
  type EnergyCheckInput,
} from './domain/recipes/energyCheck';
export { RECIPE_KINDS, type RecipeKind } from './domain/recipes/recipeKind';
export {
  recipeNutrition,
  type RecipeNutritionResult,
} from './domain/recipes/recipeNutrition';
export {
  calculateYield,
  nutrientsForCookedPortion,
  type RawIngredient,
  type YieldCalculation,
} from './domain/recipes/yieldCalculator';

export {
  MEAL_SLOTS,
  summarizeDay,
  type DaySummary,
  type LoggedMealInput,
  type MealSlotSummary,
  type MetricProgress,
  type SummarizeDayInput,
} from './domain/mealLog/daySummary';
export {
  dayTotalsExcludingSlot,
  mealTotals,
  proteinOutsideRangeG,
  type LoggedMealSlot,
  type MealLineInput,
} from './domain/mealLog/mealTotals';
export {
  suggestGramsForProtein,
  type ProteinSuggestionInput,
} from './domain/mealLog/proteinSuggestion';
export {
  recipeForRole,
  type BatchPlan,
  type DayNeed,
  type PlannedFresh,
  type PlannedLine,
  type PlannedRecipe,
} from './domain/planner/batchPlan';
export {
  RAW_ROUNDING_STEP_G,
  planBatch,
  roundUpToStep,
} from './domain/planner/batchPlanner';
export {
  MAX_PLAN_DAYS,
  PLAN_ROLES,
  batchPlanInputFromDay,
  componentForRole,
  consecutiveDays,
  createBatchPlanInput,
  createFreshAddition,
  createPlanComponent,
  createPlanRecipe,
  isBaseRole,
  leftoverNutrients,
  type BatchPlanFromDayOptions,
  type BatchPlanInput,
  type BatchPlanInputParams,
  type FreshAddition,
  type PantryLeftover,
  type PlanComponent,
  type PlanComponentInput,
  type PlanIngredientLine,
  type PlanRecipe,
  type PlanRecipeInput,
  type PlanRole,
} from './domain/planner/planInputs';
export {
  buildShoppingList,
  type ShoppingItem,
  type ShoppingList,
} from './domain/planner/shoppingList';

export {
  ENTITY_NAMES,
  ENTITY_SCHEMAS,
  appSettingSchema,
  batchItemSchema,
  batchSessionSchema,
  dayLogSchema,
  dayTypeSchema,
  dayTypeTargetSchema,
  hydrationLogSchema,
  ingredientSchema,
  isoDateSchema,
  isoTimestampSchema,
  mealComponentSchema,
  mealLogSchema,
  recipeIngredientSchema,
  recipeKindSchema,
  recipeSchema,
  recipeStepSchema,
  recipeToolSchema,
  toolSchema,
  userProfileSchema,
  uuidV7Schema,
  weekScheduleSchema,
  type EntityName,
  type EntityRow,
  type EntityRowMap,
} from './schema/entities';
export {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  parseBackup,
  serializeBackup,
  type BackupTables,
  type BackupV3,
  type ParseBackupError,
  type ParseBackupResult,
} from './backup/backupV3';
export {
  LegacyImportError,
  legacyToV3,
  type LegacyImportErrorCode,
  type LegacyImportOptions,
} from './backup/legacyImport';
export {
  mergeRows,
  type MergeResult,
  type VersionedRow,
} from './backup/merge';
export {
  INGREDIENT_CATEGORIES,
  MAX_REQUEST_TOOL_NAMES,
  aiLocaleSchema,
  ingredientMacrosRequestSchema,
  ingredientMacrosSchema,
  recipeDraftIngredientSchema,
  recipeDraftSchema,
  recipeFromIngredientsRequestSchema,
  type AiLocale,
  type IngredientMacros,
  type IngredientMacrosRequest,
  type RecipeDraft,
  type RecipeDraftIngredient,
  type RecipeDraftStep,
  MAX_RECIPE_YIELD_FACTOR,
  recipeDraftStepSchema,
  type RecipeFromIngredientsRequest,
} from './schema/ai';
