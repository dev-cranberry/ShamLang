import rawErrorDirectory from './error-directory.json';
import type {
  Decision,
  DetectType,
  DirectoryLoadResult,
  ErrorDirectoryRecord,
  LevelPolicy,
  StrictnessLevel,
  ValidationIssue,
} from './types';

const VALID_DECISIONS: ReadonlySet<string> = new Set<Decision>(['accept', 'warn', 'refuse']);
const VALID_DETECT_TYPES: ReadonlySet<string> = new Set<DetectType>([
  'regex',
  'token_pattern',
  'syntax_error_message',
]);
const STRICTNESS_LEVELS: readonly StrictnessLevel[] = ['gentle', 'standard', 'strict'];

const REQUIRED_STRING_FIELDS = [
  'id',
  'status',
  'category',
  'title',
  'detect_type',
  'detect_match',
  'interpretation',
  'explain',
] as const;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateLevelPolicy(
  levelsObj: Record<string, unknown>,
  level: StrictnessLevel,
  reasons: string[]
): LevelPolicy | null {
  const entry = levelsObj[level];
  if (!entry || typeof entry !== 'object') {
    reasons.push(`missing levels.${level}`);
    return null;
  }

  const record = entry as Record<string, unknown>;
  const decision = typeof record.decision === 'string' ? record.decision.trim() : '';

  if (!VALID_DECISIONS.has(decision)) {
    reasons.push(`invalid ${level}.decision "${String(record.decision ?? '')}"`);
    return null;
  }

  const hasPenalty = record.penalty !== undefined;
  const penalty = hasPenalty ? Number(record.penalty) : undefined;
  if (hasPenalty && (!Number.isFinite(penalty) || (penalty ?? -1) < 0)) {
    reasons.push(`invalid ${level}.penalty "${String(record.penalty ?? '')}"`);
    return null;
  }

  return hasPenalty ? { decision: decision as Decision, penalty } : { decision: decision as Decision };
}

function validateRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>
): { record: ErrorDirectoryRecord | null; issue: ValidationIssue | null } {
  if (!raw || typeof raw !== 'object') {
    return {
      record: null,
      issue: { index, id: null, reasons: ['record is not an object'] },
    };
  }

  const obj = raw as Record<string, unknown>;
  const reasons: string[] = [];

  const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
  const idForReport = rawId || null;

  if (!rawId) {
    reasons.push('missing id');
  } else if (seenIds.has(rawId)) {
    reasons.push(`duplicate id "${rawId}"`);
  } else {
    seenIds.add(rawId);
  }

  for (const field of REQUIRED_STRING_FIELDS) {
    if (field === 'id') continue;
    if (!isNonEmptyString(obj[field])) {
      reasons.push(`missing required field "${field}"`);
    }
  }

  const detectType = typeof obj.detect_type === 'string' ? obj.detect_type.trim() : '';
  if (detectType && !VALID_DETECT_TYPES.has(detectType)) {
    reasons.push(`invalid detect_type "${detectType}"`);
  }

  let validatedLevels: Record<StrictnessLevel, LevelPolicy> | null = null;
  if (!obj.levels || typeof obj.levels !== 'object') {
    reasons.push('missing required field "levels"');
  } else {
    const levelsObj = obj.levels as Record<string, unknown>;
    const gentle = validateLevelPolicy(levelsObj, 'gentle', reasons);
    const standard = validateLevelPolicy(levelsObj, 'standard', reasons);
    const strict = validateLevelPolicy(levelsObj, 'strict', reasons);
    if (gentle && standard && strict) {
      validatedLevels = { gentle, standard, strict };
    }
  }

  if (reasons.length > 0 || !validatedLevels) {
    return {
      record: null,
      issue: { index, id: idForReport, reasons },
    };
  }

  const topPenalty =
    typeof obj.penalty === 'number' && Number.isFinite(obj.penalty) && obj.penalty >= 0
      ? obj.penalty
      : undefined;

  return {
    record: {
      id: rawId,
      status: String(obj.status).trim(),
      ...(typeof obj.track === 'string'
        ? { track: obj.track as ErrorDirectoryRecord['track'] }
        : {}),
      category: String(obj.category).trim(),
      title: String(obj.title).trim(),
      detect_type: detectType as DetectType,
      detect_match: String(obj.detect_match),
      interpretation: String(obj.interpretation).trim(),
      ...(topPenalty !== undefined ? { penalty: topPenalty } : {}),
      levels: validatedLevels,
      explain: String(obj.explain).trim(),
      wrong_example: typeof obj.wrong_example === 'string' ? obj.wrong_example : '',
      right_example: typeof obj.right_example === 'string' ? obj.right_example : '',
      source: typeof obj.source === 'string' ? obj.source.trim() : '',
    },
    issue: null,
  };
}

/**
 * Validates all records in the compiled JSON error directory and returns only
 * valid records with status === "tested".
 */
export function loadErrorDirectory(
  rawRecords: readonly unknown[] = rawErrorDirectory as unknown[]
): DirectoryLoadResult {
  const seenIds = new Set<string>();
  const validRecords: ErrorDirectoryRecord[] = [];
  const loadedRecords: ErrorDirectoryRecord[] = [];
  const issues: ValidationIssue[] = [];
  let skippedUntestedCount = 0;

  for (let i = 0; i < rawRecords.length; i++) {
    const { record, issue } = validateRecord(rawRecords[i], i, seenIds);
    if (issue) {
      issues.push(issue);
      console.warn(
        `[ForgivingDirectory] Skipped invalid record at index ${issue.index}` +
          `${issue.id ? ` (${issue.id})` : ''}: ${issue.reasons.join('; ')}`
      );
      continue;
    }

    if (record) {
      validRecords.push(record);
      if (record.status === 'tested') {
        loadedRecords.push(record);
      } else {
        skippedUntestedCount++;
      }
    }
  }

  const summary =
    `[ForgivingDirectory] Loaded ${loadedRecords.length} tested record(s) ` +
    `(${rawRecords.length} total, ${validRecords.length} valid, ` +
    `${skippedUntestedCount} skipped with non-"tested" status, ${issues.length} invalid).`;

  if (issues.length > 0) {
    console.warn(summary);
  } else {
    console.info(summary);
  }

  return {
    records: loadedRecords,
    totalRaw: rawRecords.length,
    validCount: validRecords.length,
    loadedCount: loadedRecords.length,
    skippedUntestedCount,
    invalidCount: issues.length,
    issues,
  };
}

export { STRICTNESS_LEVELS };
