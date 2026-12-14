export { callAIExplain } from './aiExplainStub';
export { buildDirectoryFix } from './directoryFixer';
export { loadErrorDirectory, STRICTNESS_LEVELS } from './directoryLoader';
export { ForgivingEngine, type EvaluateFailureInput } from './engine';
export {
  DEFAULT_REPAIR_BUDGET_MS,
  GENERIC_REPAIR_PENALTY,
  attemptGenericRepair,
  attemptGenericRepairWithBudget,
  replaceLineInCode,
  type GenericRepairAttemptOptions,
  type GenericRepairSearchResult,
} from './genericRepair';
export { resolveStrictnessLevel, strictnessLevelToSlider } from './strictness';
export {
  EpisodeScorer,
  UNCLASSIFIED_BLOCK_PENALTY,
  computeRunScore,
  computeTeacherClassSummary,
  formatTeacherExportCsv,
  type EpisodeSnapshot,
  type EpisodeStatus,
  type RunScoreDeduction,
  type RunScoreSummary,
  type TeacherClassSummary,
  type TeacherExportRow,
} from './scoring';
export {
  anonymizeLineToTokenPattern,
  clearMissLog,
  downloadMissLogJson,
  exportMissLogJson,
  getMissLog,
  logMiss,
  type MissLogEntry,
  type MissStage,
} from './missLogger';
export {
  PYTHON_CORE_BUILTINS,
  PYTHON_KEYWORDS,
  levenshteinDistance,
  tokenizePython,
  type PyToken,
  type PyTokenKind,
} from './tokenizer';
export { matchTokenPattern, type TokenPatternMatch } from './tokenPatternMatcher';
export type {
  Decision,
  DetectType,
  DirectoryLoadResult,
  DirectoryMatchOutcome,
  ErrorDirectoryRecord,
  EvaluationOptions,
  ForgivingOutcome,
  GenericRepairOutcome,
  LevelPolicy,
  LineDiff,
  ParseCheckFn,
  ParseCheckResult,
  ProgramEvaluationResult,
  PythonParseError,
  StrictnessConfig,
  StrictnessLevel,
  UnresolvedErrorOutcome,
  ValidationIssue,
} from './types';
