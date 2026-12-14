import { callAIExplain } from './aiExplainStub';
import { buildDirectoryFix } from './directoryFixer';
import { loadErrorDirectory } from './directoryLoader';
import {
  DEFAULT_REPAIR_BUDGET_MS,
  attemptGenericRepairWithBudget,
} from './genericRepair';
import { UNCLASSIFIED_BLOCK_PENALTY, computeRunScore } from './scoring';
import { resolveStrictnessLevel } from './strictness';
import { checkStaticUndefinedNames } from './staticNameCheck';
import { detectSuspiciousPatterns } from './suspiciousRules';
import {
  PYTHON_CORE_BUILTINS,
  PYTHON_KEYWORDS,
  levenshteinDistance,
  maskStringsAndComments,
  tokenizePython,
} from './tokenizer';
import { matchTokenPattern, type TokenPatternMatch } from './tokenPatternMatcher';
import type {
  DirectoryMatchOutcome,
  ErrorDirectoryRecord,
  EvaluationOptions,
  ForgivingOutcome,
  ParseCheckFn,
  ProgramEvaluationResult,
  PythonParseError,
  StrictnessConfig,
  StrictnessLevel,
} from './types';

const MAX_REPAIRS = 10;

export interface EvaluateFailureInput {
  code: string;
  error: PythonParseError;
  parseCheck: ParseCheckFn;
  strictness: StrictnessConfig | StrictnessLevel;
  options?: EvaluationOptions;
}

function compileRegex(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, 'm');
  } catch {
    return null;
  }
}

function buildPlainLanguageUnresolvedMessage(error: PythonParseError): string {
  const linePrefix = error.line ? `Line ${error.line}: ` : '';
  const detail = error.message
    ? `${error.errorType}: ${error.message}`
    : error.errorType || 'syntax error';
  return `${linePrefix}Python couldn't understand this line (${detail}). Check spelling, punctuation, and indentation.`;
}

function buildErrorSignature(error: PythonParseError): string {
  return `${error.errorType || 'Error'}: ${error.message || 'unknown'}`;
}

export class ForgivingEngine {
  private readonly records: ErrorDirectoryRecord[];
  private readonly regexRecords: ErrorDirectoryRecord[];
  private readonly tokenRecords: ErrorDirectoryRecord[];
  private readonly syntaxMessageRecords: ErrorDirectoryRecord[];

  constructor(records?: ErrorDirectoryRecord[]) {
    this.records = records ?? loadErrorDirectory().records;
    this.regexRecords = this.records.filter((r) => r.detect_type === 'regex');
    this.tokenRecords = this.records.filter((r) => r.detect_type === 'token_pattern');
    this.syntaxMessageRecords = this.records.filter(
      (r) => r.detect_type === 'syntax_error_message'
    );
  }

  get loadedRecordCount(): number {
    return this.records.length;
  }

  /**
   * Runs multi-mistake repair in a loop (up to MAX_REPAIRS = 10) on a working
   * copy until the code parses, a non-auto-runnable outcome is hit, or no
   * repair is found. Never mutates the student's original code.
   */
  evaluateProgram(
    code: string,
    parseCheck: ParseCheckFn,
    strictness: StrictnessConfig | StrictnessLevel,
    options?: EvaluationOptions
  ): ProgramEvaluationResult {
    let workingCode = code;
    const outcomes: ForgivingOutcome[] = [];

    for (let step = 0; step < MAX_REPAIRS; step++) {
      const check = parseCheck(workingCode);
      if (check.ok) {
        const level: StrictnessLevel =
          typeof strictness === 'string'
            ? strictness
            : resolveStrictnessLevel(strictness);
        const builtinRec = this.records.find((r) => r.id === 'PY-SPELLING-002');
        const staticNames = checkStaticUndefinedNames(
          workingCode,
          parseCheck,
          level,
          builtinRec
        );
        const suspicious = detectSuspiciousPatterns(staticNames.workingCode);
        const allOutcomes = [...outcomes, ...staticNames.outcomes, ...suspicious];
        const attemptScore = computeRunScore(allOutcomes).score;
        if (staticNames.hasBlockingUndefined) {
          return {
            outcomes: allOutcomes,
            finalCode: null,
            shouldRun: false,
            stoppedReason: 'unresolved',
            summaryMessage:
              "The program didn't run because one or more names are not defined.",
            attemptScore,
            budgetExhausted: false,
          };
        }
        return {
          outcomes: allOutcomes,
          finalCode: staticNames.workingCode,
          shouldRun: true,
          stoppedReason: 'parsed',
          summaryMessage: null,
          attemptScore,
          budgetExhausted: false,
        };
      }

      const outcome = this.evaluateFailure({
        code: workingCode,
        error: check.error,
        parseCheck,
        strictness,
        options,
      });
      outcomes.push(outcome);

      if (outcome.kind === 'directory_match' && outcome.shouldRun && outcome.correctedCode) {
        workingCode = outcome.correctedCode;
        continue;
      }

      const fixedCount = outcomes.length - 1;
      const fixedNote =
        fixedCount > 0
          ? `${fixedCount} earlier mistake${fixedCount === 1 ? ' was' : 's were'} repaired, but `
          : '';

      const isBudgetExhausted =
        outcome.kind === 'unresolved' && outcome.budgetExhausted;

      let summaryMessage = `${fixedNote}the program didn't run because `;
      if (outcome.kind === 'generic_repair') {
        summaryMessage += `line ${outcome.line} needs your confirmation ("Did you mean this?").`;
      } else if (outcome.kind === 'directory_match' && outcome.decision === 'refuse') {
        summaryMessage += `line ${outcome.line} has a mistake that isn't auto-run at this strictness level.`;
      } else if (outcome.kind === 'directory_match') {
        summaryMessage += `line ${outcome.line} could not be automatically repaired.`;
      } else if (isBudgetExhausted) {
        summaryMessage += `we ran out of time trying to repair line ${outcome.line ?? 1}.`;
      } else {
        summaryMessage += `Python couldn't understand line ${outcome.line ?? 1}.`;
      }

      return {
        outcomes,
        finalCode: null,
        shouldRun: false,
        stoppedReason:
          outcome.kind === 'directory_match' ? 'refuse' : outcome.kind,
        summaryMessage:
          summaryMessage.charAt(0).toUpperCase() + summaryMessage.slice(1),
        attemptScore: computeRunScore(outcomes).score,
        budgetExhausted: isBudgetExhausted,
      };
    }

    return {
      outcomes,
      finalCode: null,
      shouldRun: false,
      stoppedReason: 'max_repairs',
      summaryMessage:
        "The program didn't run because it still has syntax errors after 10 automatic repairs.",
      attemptScore: computeRunScore(outcomes).score,
      budgetExhausted: false,
    };
  }

  /**
   * Evaluates a failed Python run/parse against the error directory, then
   * generic mechanical repair, then plain-language fallback + AI stub.
   * Never mutates the caller's original code.
   */
  evaluateFailure(input: EvaluateFailureInput): ForgivingOutcome {
    const { code, error, parseCheck } = input;
    const level: StrictnessLevel =
      typeof input.strictness === 'string'
        ? input.strictness
        : resolveStrictnessLevel(input.strictness);

    const lines = code.split('\n');
    const targetLine =
      error.line && error.line >= 1 && error.line <= lines.length ? error.line : 1;

    const matched = this.matchAndVerifyDirectory(
      code,
      error,
      targetLine,
      level,
      parseCheck
    );
    if (matched) {
      return matched;
    }

    // No directory match -> try small mechanical repairs on the failing line
    const budgetMs = input.options?.repairBudgetMs ?? DEFAULT_REPAIR_BUDGET_MS;
    const now = input.options?.now ?? (() => performance.now());
    const searchStart = now();

    const generic = attemptGenericRepairWithBudget(
      code,
      targetLine,
      parseCheck,
      false,
      { budgetMs, now }
    );
    if (generic.status === 'found') {
      return generic.outcome;
    }

    let budgetExhausted = generic.status === 'budget_exhausted';

    // Backward search for unclosed brackets/quotes/triple quotes reported later in the file
    if (!budgetExhausted) {
      for (let backLine = targetLine - 1; backLine >= 1; backLine--) {
        const remainingBudget = budgetMs - (now() - searchStart);
        if (remainingBudget <= 0) {
          budgetExhausted = true;
          break;
        }
        const backRepair = attemptGenericRepairWithBudget(
          code,
          backLine,
          parseCheck,
          true,
          { budgetMs: remainingBudget, now }
        );
        if (backRepair.status === 'found') {
          return backRepair.outcome;
        }
        if (backRepair.status === 'budget_exhausted') {
          budgetExhausted = true;
          break;
        }
      }
    }

    // Still nothing -> plain-language message + AI explain stub
    const errorSignature = buildErrorSignature(error);
    const aiHint = callAIExplain(errorSignature, code);
    const reportedLine = error.line ?? targetLine;

    if (budgetExhausted) {
      return {
        kind: 'unresolved',
        line: reportedLine,
        errorSignature,
        message: `Line ${reportedLine}: We ran out of time trying to find a fix for this line.`,
        aiHint,
        penalty: 0,
        budgetExhausted: true,
        shouldRun: false,
      };
    }

    return {
      kind: 'unresolved',
      line: reportedLine,
      errorSignature,
      message: buildPlainLanguageUnresolvedMessage(error),
      aiHint,
      penalty: UNCLASSIFIED_BLOCK_PENALTY,
      budgetExhausted: false,
      shouldRun: false,
    };
  }

  /**
   * Produces a plain-language explanation (or "Did you mean...?" for NameError)
   * when Python fails at runtime.
   */
  evaluateRuntimeError(code: string, error: PythonParseError): ForgivingOutcome {
    const lines = code.split('\n');
    const lineNum =
      error.line && error.line >= 1 && error.line <= lines.length ? error.line : 1;
    const linePrefix = `Line ${lineNum}: `;

    if (error.errorType === 'NameError') {
      const m = /name '([^']+)' is not defined/.exec(error.message);
      const missingName = m?.[1];
      if (missingName) {
        const tokens = tokenizePython(code);
        const candidates = new Set<string>([
          ...PYTHON_CORE_BUILTINS,
          ...PYTHON_KEYWORDS,
        ]);
        for (let i = 0; i < tokens.length; i++) {
          const t = tokens[i];
          const next = tokens[i + 1];
          if (t.kind === 'NAME' && next?.kind === 'OP' && next.value === '=') {
            candidates.add(t.value);
          }
          if (
            t.kind === 'KEYWORD' &&
            (t.value === 'def' || t.value === 'class' || t.value === 'for') &&
            next?.kind === 'NAME'
          ) {
            candidates.add(next.value);
          }
        }

        let best: string | null = null;
        let bestDist = 3;
        for (const cand of candidates) {
          if (cand === missingName) continue;
          const d = levenshteinDistance(missingName.toLowerCase(), cand.toLowerCase());
          if (d <= 2 && d < bestDist) {
            bestDist = d;
            best = cand;
          }
        }

        const originalLine = lines[lineNum - 1] ?? '';
        if (best && originalLine.includes(missingName)) {
          const fixedLine = originalLine.replace(
            new RegExp(`\\b${missingName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
            best
          );
          return {
            kind: 'generic_repair',
            line: lineNum,
            promptTitle: 'Did you mean this?',
            description: `Did you mean '${best}' instead of '${missingName}'?`,
            editCost: bestDist,
            penalty: 0,
            correctedCode: code,
            diff: { line: lineNum, before: originalLine, after: fixedLine },
            shouldRun: false,
          };
        }

        return {
          kind: 'unresolved',
          line: lineNum,
          errorSignature: buildErrorSignature(error),
          message: `${linePrefix}Variable '${missingName}' was never defined. Give it a value before using it.`,
          aiHint: null,
          penalty: 0,
          budgetExhausted: false,
          shouldRun: false,
        };
      }
    }

    return {
      kind: 'unresolved',
      line: lineNum,
      errorSignature: buildErrorSignature(error),
      message: `${linePrefix}${error.errorType}: ${error.message}`,
      aiHint: null,
      penalty: 0,
      budgetExhausted: false,
      shouldRun: false,
    };
  }

  private isVerifiedFix(
    correctedCode: string | null,
    matchLine: number,
    originalError: PythonParseError,
    parseCheck: ParseCheckFn
  ): boolean {
    if (!correctedCode) return false;
    const next = parseCheck(correctedCode);
    if (next.ok) return true;
    if (next.error.line !== null && next.error.line > matchLine) return true;
    if (next.error.message !== originalError.message && next.error.line !== originalError.line) {
      return true;
    }
    return false;
  }

  private matchAndVerifyDirectory(
    code: string,
    error: PythonParseError,
    targetLine: number,
    level: StrictnessLevel,
    parseCheck: ParseCheckFn
  ): DirectoryMatchOutcome | null {
    const maskedLines = maskStringsAndComments(code).split('\n');
    const candidateLines = targetLine > 1 ? [targetLine, targetLine - 1] : [targetLine];

    const tryRecord = (
      record: ErrorDirectoryRecord,
      line: number,
      tokenMatch?: TokenPatternMatch
    ): DirectoryMatchOutcome | null => {
      const outcome = this.buildDirectoryOutcome(
        record,
        level,
        code,
        line,
        parseCheck,
        tokenMatch
      );

      // Ambiguous missing-indent: don't guess/auto-run, but CPython confirmed IndentationError -> charge canonical penalty.
      if (
        error.errorType === 'IndentationError' ||
        record.category === 'indentation'
      ) {
        return {
          ...outcome,
          decision: 'refuse',
          penalty: record.levels.standard.penalty,
          shouldRun: false,
          message:
            outcome.message ??
            record.explain ??
            `Line ${line}: Missing indentation after the block header above.`,
        };
      }

      if (this.isVerifiedFix(outcome.correctedCode, line, error, parseCheck)) {
        return outcome;
      }

      return null;
    };

    // 1. Regex match ONLY at or near targetLine, using masked strings/comments
    for (const lineNum of candidateLines) {
      const maskedLine = maskedLines[lineNum - 1] ?? '';
      for (const record of this.regexRecords) {
        const re = compileRegex(record.detect_match);
        if (!re || !re.test(maskedLine)) continue;
        const verified = tryRecord(record, lineNum);
        if (verified) return verified;
      }
    }

    // 2. Token pattern match at or near targetLine
    const tokens = tokenizePython(code);
    for (const lineNum of candidateLines) {
      for (const record of this.tokenRecords) {
        const tm = matchTokenPattern(record, tokens, lineNum);
        if (!tm) continue;
        const verified = tryRecord(record, tm.line, tm);
        if (verified) return verified;
      }
    }

    // 3. Syntax error message match at targetLine
    const fullErrorText = `${error.errorType}: ${error.message}\n${error.rawTraceback}`;
    for (const record of this.syntaxMessageRecords) {
      const re = compileRegex(record.detect_match);
      if (!re) continue;
      if (re.test(error.message) || re.test(fullErrorText)) {
        const verified = tryRecord(record, targetLine);
        if (verified) return verified;
      }
    }

    return null;
  }

  private buildDirectoryOutcome(
    record: ErrorDirectoryRecord,
    level: StrictnessLevel,
    code: string,
    line: number,
    parseCheck: ParseCheckFn,
    tokenMatch?: TokenPatternMatch
  ): DirectoryMatchOutcome {
    const policy = record.levels[level];
    const fix = buildDirectoryFix(record, code, line, parseCheck, tokenMatch);

    const canExecuteCorrected =
      policy.decision !== 'refuse' && fix.correctedCode !== null;

    let message: string | null = null;
    if (policy.decision === 'warn' || policy.decision === 'refuse') {
      message = record.explain;
    }

    return {
      kind: 'directory_match',
      record,
      decision: policy.decision,
      penalty: record.levels.standard.penalty,
      line,
      correctedCode: fix.correctedCode,
      diff: fix.diff,
      message,
      shouldRun: canExecuteCorrected,
    };
  }
}
