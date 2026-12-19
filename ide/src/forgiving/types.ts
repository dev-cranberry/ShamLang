export type StrictnessLevel = 'gentle' | 'standard' | 'strict';

export type Decision = 'accept' | 'warn' | 'refuse';

export type DetectType = 'regex' | 'token_pattern' | 'syntax_error_message';

export interface LevelPolicy {
  decision: Decision;
  penalty?: number;
}

export interface ErrorDirectoryRecord {
  id: string;
  status: string;
  track?: 'syntax' | 'static' | 'suspicious' | 'runtime';
  category: string;
  title: string;
  detect_type: DetectType;
  detect_match: string;
  interpretation: string;
  penalty?: number;
  levels: Record<StrictnessLevel, LevelPolicy>;
  explain: string;
  wrong_example: string;
  right_example: string;
  source: string;
}

export interface ValidationIssue {
  index: number;
  id: string | null;
  reasons: string[];
}

export interface DirectoryLoadResult {
  records: ErrorDirectoryRecord[];
  totalRaw: number;
  validCount: number;
  loadedCount: number;
  skippedUntestedCount: number;
  invalidCount: number;
  issues: ValidationIssue[];
}

export interface PythonParseError {
  line: number | null;
  column?: number | null;
  errorType: string;
  message: string;
  rawTraceback: string;
}

export type ParseCheckResult =
  | { ok: true }
  | { ok: false; error: PythonParseError };

export type ParseCheckFn = (code: string) => ParseCheckResult;

export interface LineDiff {
  line: number;
  before: string;
  after: string;
}

export interface StrictnessConfig {
  /** Slider value from settings (e.g. 0 = gentle, 1 = standard, 2 = strict). */
  sliderValue: number;
  /** Reserved hook for future teacher-level override; null/undefined uses slider. */
  teacherOverride?: StrictnessLevel | null;
}

export interface DirectoryMatchOutcome {
  kind: 'directory_match';
  record: ErrorDirectoryRecord;
  decision: Decision;
  penalty: number;
  line: number;
  correctedCode: string | null;
  diff: LineDiff | null;
  message: string | null;
  shouldRun: boolean;
  isRuntime?: boolean;
}

export interface GenericRepairOutcome {
  kind: 'generic_repair';
  line: number;
  promptTitle: 'Did you mean this?';
  description: string;
  editCost: number;
  penalty: number;
  correctedCode: string;
  diff: LineDiff;
  shouldRun: false;
}

export interface UnresolvedErrorOutcome {
  kind: 'unresolved';
  line: number | null;
  errorSignature: string;
  message: string;
  aiHint: string | null;
  penalty: number;
  budgetExhausted: boolean;
  shouldRun: false;
  isRuntime?: boolean;
}

export type ForgivingOutcome =
  | DirectoryMatchOutcome
  | GenericRepairOutcome
  | UnresolvedErrorOutcome;

export interface EvaluationOptions {
  /** Time budget in ms for generic repair search (default 250 ms). */
  repairBudgetMs?: number;
  /** Optional clock override for deterministic QA testing of budget exhaustion. */
  now?: () => number;
}

export interface ProgramEvaluationResult {
  outcomes: ForgivingOutcome[];
  finalCode: string | null;
  shouldRun: boolean;
  stoppedReason: 'parsed' | 'refuse' | 'generic_repair' | 'unresolved' | 'max_repairs' | null;
  summaryMessage: string | null;
  /** Score for this single Run attempt (0-100), solely populated by finalize(). */
  attemptScore: number;
  /** Episode score (0-100), solely populated by finalize(). */
  episodeTotal: number;
  /** Deductions breakdown produced solely by finalize(). */
  deductions: Array<{ title: string; points: number; line: number; exemptFromCap?: boolean }>;
  /** True if repair search stopped due to time budget exhaustion rather than exhausting candidates. */
  budgetExhausted: boolean;
  /** Structured JSON run trace produced solely by finalize(). */
  trace: import('./verifier').RunTrace;
}
