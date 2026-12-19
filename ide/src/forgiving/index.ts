export {
  SHOW_DIRECTORY_EXPLANATIONS,
  buildMechanicalDialogRow,
  computeEditSpan,
  describeEditMechanically,
  inferEditFixType,
  inferRecordFixType,
  type EditFixType,
  type MechanicalDialogRow,
  type MistakeSpan,
} from './fixType';
export { buildDirectoryFix } from './directoryFixer';
export { loadErrorDirectory, STRICTNESS_LEVELS } from './directoryLoader';
export { ForgivingEngine, type EvaluateFailureInput } from './engine';
export {
  MESSAGES,
  hashProgramAndLine,
  pickOpener,
  type MessageMood,
} from './messages';
export {
  DEFAULT_REPAIR_BUDGET_MS,
  attemptGenericRepair,
  attemptGenericRepairWithBudget,
  replaceLineInCode,
  type GenericRepairAttemptOptions,
  type GenericRepairSearchResult,
} from './genericRepair';
export { resolveStrictnessLevel, strictnessLevelToSlider } from './strictness';
export {
  EpisodeScorer,
  GENERIC_REPAIR_PENALTY,
  RUNTIME_ERRORS_CHARGED,
  SCORING_CONFIG,
  UNCLASSIFIED_BLOCK_PENALTY,
  computeTeacherClassSummary,
  finalize,
  formatTeacherExportCsv,
  type EpisodeSnapshot,
  type EpisodeStatus,
  type FinalizeInput,
  type FinalizeResult,
  type RunScoreDeduction,
  type RunScoreSummary,
  type TeacherClassSummary,
  type TeacherExportRow,
} from './scoring';
export {
  buildDirectoryLookup,
  verifyAndCreateEdit,
  type ConfirmedMistake,
  type Outcome,
  type RunTrace,
  type RunTraceCandidate,
  type VerifiedEdit,
} from './verifier';
export {
  anonymizeLineToTokenPattern,
  clearMissLog,
  downloadMissLogJson,
  exportMissLogJson,
  getMissLog,
  logMiss,
  reportToMarkdownLog,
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
