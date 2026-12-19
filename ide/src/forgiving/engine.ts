import { callAIExplain } from './aiExplainStub';
import { buildDirectoryFix } from './directoryFixer';
import { loadErrorDirectory } from './directoryLoader';
import {
  SHOW_DIRECTORY_EXPLANATIONS,
  describeEditMechanically,
  inferEditFixType,
  inferRecordFixType,
} from './fixType';
import { MESSAGES } from './messages';
import {
  DEFAULT_REPAIR_BUDGET_MS,
  attemptGenericRepairWithBudget,
} from './genericRepair';
import { RUNTIME_ERRORS_CHARGED, UNCLASSIFIED_BLOCK_PENALTY, finalize } from './scoring';
import { buildDirectoryLookup, type ConfirmedMistake } from './verifier';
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

function buildPlainLanguageUnresolvedMessage(error: PythonParseError, code = ''): string {
  return MESSAGES.blocked.cannotUnderstandLine(error.line ?? 1, code);
}

function buildErrorSignature(error: PythonParseError): string {
  return `${error.errorType || 'Error'}: ${error.message || 'unknown'}`;
}

export class ForgivingEngine {
  private readonly records: ErrorDirectoryRecord[];
  private readonly directoryLookup: ReadonlyMap<string, ErrorDirectoryRecord>;
  private readonly regexRecords: ErrorDirectoryRecord[];
  private readonly tokenRecords: ErrorDirectoryRecord[];
  private readonly syntaxMessageRecords: ErrorDirectoryRecord[];

  constructor(records?: ErrorDirectoryRecord[]) {
    this.records = records ?? loadErrorDirectory().records;
    this.directoryLookup = buildDirectoryLookup(this.records);
    this.regexRecords = this.records.filter((r) => r.detect_type === 'regex');
    this.tokenRecords = this.records.filter((r) => r.detect_type === 'token_pattern');
    this.syntaxMessageRecords = this.records.filter(
      (r) => r.detect_type === 'syntax_error_message'
    );
  }

  private outcomesToConfirmedMistakes(outcomes: readonly ForgivingOutcome[]): ConfirmedMistake[] {
    const mistakes: ConfirmedMistake[] = [];
    for (const o of outcomes) {
      if (o.kind === 'directory_match') {
        mistakes.push({
          kind: 'verified_edit',
          line: o.line,
          signature: o.record.title,
          directory_id: o.record.id,
          applied: o.shouldRun && o.correctedCode !== null,
        });
      } else if (o.kind === 'generic_repair') {
        mistakes.push({
          kind: 'verified_edit',
          line: o.line,
          signature: o.description,
          directory_id: null,
          applied: false,
        });
      } else if (o.kind === 'unresolved' && !o.errorSignature.startsWith('NameError:')) {
        // Every located syntax/oracle error is charged regardless of budgetExhausted.
        mistakes.push({
          kind: 'oracle_error',
          line: o.line ?? 1,
          signature: o.errorSignature,
          directory_id: null,
          applied: false,
        });
      }
    }
    return mistakes;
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
    rawCode: string,
    parseCheck: ParseCheckFn,
    strictness: StrictnessConfig | StrictnessLevel,
    options?: EvaluationOptions
  ): ProgramEvaluationResult {
    // Normalize BOM and CRLF -> LF while preserving 1-based line numbers
    const code = rawCode.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    let workingCode = code;
    const visitedStates = new Set<string>([workingCode]);
    const outcomes: ForgivingOutcome[] = [];
    const seenReportKeys = new Set<string>();
    const pushDedup = (item: ForgivingOutcome) => {
      const sig =
        item.kind === 'directory_match'
          ? item.record.id
          : item.kind === 'generic_repair'
            ? item.description
            : item.errorSignature;
      const key = `${item.line ?? 0}::${sig}`;
      if (!seenReportKeys.has(key)) {
        seenReportKeys.add(key);
        outcomes.push(item);
      }
    };
    const resolvedLevel: StrictnessLevel =
      typeof strictness === 'string'
        ? strictness
        : resolveStrictnessLevel(strictness);
    let lastOracleError: { errorType: string; line: number | null; message: string } | null = null;
    let hasBlockingConfirmation = false;
    let blockingSummary: string | null = null;
    let blockingReason: ProgramEvaluationResult['stoppedReason'] = null;

    const finalizeEvaluation = (params: {
      allOutcomes: ForgivingOutcome[];
      finalCode: string | null;
      shouldRun: boolean;
      stoppedReason: ProgramEvaluationResult['stoppedReason'];
      summaryMessage: string | null;
      budgetExhausted: boolean;
    }): ProgramEvaluationResult => {
      const deduped: ForgivingOutcome[] = [];
      const localSeen = new Set<string>();
      for (const item of params.allOutcomes) {
        const sig =
          item.kind === 'directory_match'
            ? item.record.id
            : item.kind === 'generic_repair'
              ? item.description
              : item.errorSignature;
        const key = `${item.line ?? 0}::${sig}`;
        if (!localSeen.has(key)) {
          localSeen.add(key);
          deduped.push(item);
        }
      }
      const mistakes = this.outcomesToConfirmedMistakes(deduped);
      const { outcome, scoreSummary } = finalize({
        mistakes,
        directory: this.directoryLookup,
        strictness: resolvedLevel,
        shouldRun: params.shouldRun,
        finalCode: params.finalCode,
        needsConfirmation: [],
        budgetExhausted: params.budgetExhausted,
        inputLength: code.length,
        oracleError: lastOracleError,
        candidatesTested: 0,
      });
      return {
        outcomes: deduped,
        finalCode: params.finalCode,
        shouldRun: params.shouldRun,
        stoppedReason: params.stoppedReason,
        summaryMessage: params.summaryMessage,
        attemptScore: outcome.attemptScore,
        episodeTotal: outcome.episodeTotal,
        deductions: scoreSummary.deductions,
        budgetExhausted: outcome.budgetExhausted,
        trace: outcome.trace,
      };
    };

    for (let step = 0; step < MAX_REPAIRS; step++) {
      const check = parseCheck(workingCode);
      if (check.ok) {
        const builtinRec = this.records.find((r) => r.id === 'PY-SPELLING-002');
        const staticNames = checkStaticUndefinedNames(
          workingCode,
          parseCheck,
          resolvedLevel,
          builtinRec
        );
        const suspicious = detectSuspiciousPatterns(staticNames.workingCode);
        const allOutcomes = [...outcomes, ...staticNames.outcomes, ...suspicious];
        if (staticNames.hasBlockingUndefined || hasBlockingConfirmation) {
          return finalizeEvaluation({
            allOutcomes,
            finalCode: null,
            shouldRun: false,
            stoppedReason: hasBlockingConfirmation ? (blockingReason ?? 'refuse') : 'unresolved',
            summaryMessage:
              blockingSummary ??
              "The program didn't run because one or more names are not defined.",
            budgetExhausted: false,
          });
        }
        return finalizeEvaluation({
          allOutcomes,
          finalCode: staticNames.workingCode,
          shouldRun: true,
          stoppedReason: 'parsed',
          summaryMessage: null,
          budgetExhausted: false,
        });
      }

      lastOracleError = {
        errorType: check.error.errorType,
        line: check.error.line,
        message: check.error.message,
      };

      const outcome = this.evaluateFailure({
        code: workingCode,
        error: check.error,
        parseCheck,
        strictness,
        options,
      });
      pushDedup(outcome);

      // Visited-state guard: never revisit a working-code state.
      if (
        outcome.kind === 'directory_match' &&
        outcome.shouldRun &&
        outcome.correctedCode &&
        !visitedStates.has(outcome.correctedCode)
      ) {
        visitedStates.add(outcome.correctedCode);
        workingCode = outcome.correctedCode;
        continue;
      }

      // Continue diagnosing over working copy when a confirmation-needed edit exists
      if (
        outcome.kind === 'generic_repair' &&
        outcome.correctedCode &&
        !visitedStates.has(outcome.correctedCode)
      ) {
        hasBlockingConfirmation = true;
        blockingReason = 'generic_repair';
        blockingSummary =
          blockingSummary ??
          `The program didn't run because line ${outcome.line} needs your confirmation ("Did you mean this?").`;
        visitedStates.add(outcome.correctedCode);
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
        summaryMessage += `Python couldn't understand line ${outcome.line}.`;
      } else if (outcome.kind === 'directory_match') {
        summaryMessage += `line ${outcome.line} could not be automatically repaired.`;
      } else if (isBudgetExhausted) {
        summaryMessage += `we ran out of time trying to repair line ${outcome.line ?? 1}.`;
      } else {
        summaryMessage += `Python couldn't understand line ${outcome.line ?? 1}.`;
      }

      return finalizeEvaluation({
        allOutcomes: outcomes,
        finalCode: null,
        shouldRun: false,
        stoppedReason:
          outcome.kind === 'directory_match' ? 'refuse' : outcome.kind,
        summaryMessage:
          summaryMessage.charAt(0).toUpperCase() + summaryMessage.slice(1),
        budgetExhausted: isBudgetExhausted,
      });
    }

    return finalizeEvaluation({
      allOutcomes: outcomes,
      finalCode: null,
      shouldRun: false,
      stoppedReason: 'max_repairs',
      summaryMessage:
        "The program didn't run because it still has syntax errors after 10 automatic repairs.",
      budgetExhausted: false,
    });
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

    // For IndentationError ("unexpected indent") at line N:
    // First try to make line N-1 a valid block header (keyword typo, missing ':', brackets).
    if (
      error.errorType === 'IndentationError' &&
      /unexpected indent/i.test(error.message) &&
      targetLine >= 2
    ) {
      let headerLine = targetLine - 1;
      while (headerLine >= 1 && !lines[headerLine - 1].trim()) {
        headerLine -= 1;
      }
      if (headerLine >= 1) {
        const headerRepair = attemptGenericRepairWithBudget(
          code,
          headerLine,
          parseCheck,
          true,
          { budgetMs: input.options?.repairBudgetMs ?? DEFAULT_REPAIR_BUDGET_MS }
        );
        if (headerRepair.status === 'found') {
          const desc = headerRepair.outcome.description;
          const recId = /^Insert missing '[)\]}]'$/.test(desc)
            ? 'PY-BRACKETS-001'
            : /^Insert missing ':'$/.test(desc)
              ? 'PY-COLON-001'
              : 'PY-SPELLING-001';
          const rec = this.directoryLookup.get(recId);
          if (rec) {
            const policy = rec.levels[level];
            return {
              kind: 'directory_match',
              record: rec,
              decision: policy.decision,
              penalty: rec.penalty ?? policy.penalty ?? 0,
              line: headerRepair.outcome.line,
              correctedCode: headerRepair.outcome.correctedCode,
              diff: headerRepair.outcome.diff,
              message:
                policy.decision === 'accept'
                  ? null
                  : SHOW_DIRECTORY_EXPLANATIONS
                    ? rec.explain
                    : describeEditMechanically(headerRepair.outcome.diff),
              shouldRun: policy.decision !== 'refuse',
            };
          }
        }
        // Try keyword typo at statement start + ':' when both are missing on headerLine
        const hdrText = lines[headerLine - 1];
        const kwMatch = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)\b(.*)$/.exec(hdrText);
        if (kwMatch && !hdrText.trimEnd().endsWith(':')) {
          const [, indent, word, rest] = kwMatch;
          const blockKws = ['if', 'elif', 'else', 'for', 'while', 'def', 'class', 'try', 'except', 'with'];
          const maxD = word.length <= 5 ? 1 : 2;
          if (word.length > 2) {
            for (const kw of blockKws) {
              if (levenshteinDistance(word.toLowerCase(), kw) <= maxD) {
                const fixedHdr = `${indent}${kw}${rest}`;
                const candCode = [...lines.slice(0, headerLine - 1), fixedHdr, ...lines.slice(headerLine)].join('\n');
                const withColon = `${indent}${kw}${rest.trimEnd()}:`;
                const colonCode = [...lines.slice(0, headerLine - 1), withColon, ...lines.slice(headerLine)].join('\n');
                if (parseCheck(colonCode).ok) {
                  const rec = this.directoryLookup.get('PY-SPELLING-001');
                  if (rec) {
                    const policy = rec.levels[level];
                    const diff = { line: headerLine, before: hdrText, after: fixedHdr };
                    return {
                      kind: 'directory_match',
                      record: rec,
                      decision: policy.decision,
                      penalty: rec.penalty ?? policy.penalty ?? 0,
                      line: headerLine,
                      correctedCode: candCode,
                      diff,
                      message: policy.decision === 'accept' ? null : describeEditMechanically(diff),
                      shouldRun: policy.decision !== 'refuse',
                    };
                  }
                }
              }
            }
          }
        }
      }
    }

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
      { budgetMs, now, error }
    );
    const tryMapGenericBracket = (cand: Extract<typeof generic, { status: 'found' }>['outcome']) => {
      if (
        /^Insert missing '[)\]}]'$/.test(cand.description) ||
        /^Replace '[)\]}]' with '[)\]}]'$/.test(cand.description) ||
        /^Remove extra '[)\]}]'$/.test(cand.description) ||
        cand.description.startsWith('Remove extra stray character')
      ) {
        const bracketRecId = cand.description.startsWith('Remove extra stray character')
          ? 'PY-OTHER-032'
          : cand.description.startsWith('Replace ')
            ? 'PY-BRACKETS-002'
            : cand.description.startsWith('Remove ')
              ? 'PY-BRACKETS-008'
              : 'PY-BRACKETS-001';
        const bracketRec = this.directoryLookup.get(bracketRecId);
        if (bracketRec) {
          const policy = bracketRec.levels[level];
          const canRun = policy.decision !== 'refuse';
          const editType = inferEditFixType(cand.diff);
          const recType = inferRecordFixType(bracketRec);
          if (recType === null || recType === editType) {
            return {
              kind: 'directory_match' as const,
              record: bracketRec,
              decision: policy.decision,
              penalty: bracketRec.penalty ?? policy.penalty ?? 0,
              line: cand.line,
              correctedCode: cand.correctedCode,
              diff: cand.diff,
              message:
                policy.decision === 'accept'
                  ? null
                  : SHOW_DIRECTORY_EXPLANATIONS
                    ? bracketRec.explain
                    : describeEditMechanically(cand.diff),
              shouldRun: canRun,
            };
          }
        }
      }
      return null;
    };

    if (generic.status === 'found') {
      const mapped = tryMapGenericBracket(generic.outcome);
      if (mapped) return mapped;
      return generic.outcome;
    }

    // Try keyword typo at statement start + ':' when both are missing on targetLine
    const tgtText = lines[targetLine - 1] ?? '';
    const kwTgt = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)\b(.*)$/.exec(tgtText);
    if (kwTgt && !tgtText.trimEnd().endsWith(':')) {
      const [, indent, word, rest] = kwTgt;
      const blockKws = ['if', 'elif', 'else', 'for', 'while', 'def', 'class', 'try', 'except', 'with'];
      const maxD = word.length <= 5 ? 1 : 2;
      if (word.length > 2) {
        for (const kw of blockKws) {
          if (levenshteinDistance(word.toLowerCase(), kw) <= maxD) {
            const fixedHdr = `${indent}${kw}${rest}`;
            const candCode = [...lines.slice(0, targetLine - 1), fixedHdr, ...lines.slice(targetLine)].join('\n');
            const withColon = `${indent}${kw}${rest.trimEnd()}:`;
            const colonCode = [...lines.slice(0, targetLine - 1), withColon, ...lines.slice(targetLine)].join('\n');
            if (parseCheck(colonCode).ok) {
              const rec = this.directoryLookup.get('PY-SPELLING-001');
              if (rec) {
                const policy = rec.levels[level];
                const diff = { line: targetLine, before: tgtText, after: fixedHdr };
                return {
                  kind: 'directory_match',
                  record: rec,
                  decision: policy.decision,
                  penalty: rec.penalty ?? policy.penalty ?? 0,
                  line: targetLine,
                  correctedCode: candCode,
                  diff,
                  message: policy.decision === 'accept' ? null : describeEditMechanically(diff),
                  shouldRun: policy.decision !== 'refuse',
                };
              }
            }
          }
        }
      }
    }

    let budgetExhausted = generic.status === 'budget_exhausted';

    // Multi-mistake safe partial progress: when an unclosed delimiter on targetLine
    // cannot make the whole file parse yet because a later line also has an error,
    // accept Insert missing ')' / ']' / '}' if it strictly advances the oracle error line.
    if (!budgetExhausted && /was never closed/i.test(error.message)) {
      const remainingBudget = budgetMs - (now() - searchStart);
      if (remainingBudget > 0) {
        const partial = attemptGenericRepairWithBudget(
          code,
          targetLine,
          parseCheck,
          true,
          { budgetMs: remainingBudget, now }
        );
        if (partial.status === 'found') {
          const mapped = tryMapGenericBracket(partial.outcome);
          if (mapped) return mapped;
        } else if (partial.status === 'budget_exhausted') {
          budgetExhausted = true;
        }
      } else {
        budgetExhausted = true;
      }
    }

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

    if (
      /unexpected character after line continuation character|invalid.*character|non-printable/i.test(
        error.message
      )
    ) {
      const strayRec = this.directoryLookup.get('PY-OTHER-032');
      if (strayRec) {
        return {
          kind: 'directory_match',
          record: strayRec,
          decision: 'refuse',
          penalty: strayRec.penalty ?? strayRec.levels.standard.penalty ?? 2,
          line: reportedLine,
          correctedCode: null,
          diff: null,
          message: buildPlainLanguageUnresolvedMessage(error),
          shouldRun: false,
        };
      }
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
   * Stage 2 (Runtime Track): maps (exception type, message pattern, line context)
   * to a plain-language headline (never raw Python error text) and runtime directory entry.
   */
  evaluateRuntimeError(code: string, error: PythonParseError): ForgivingOutcome {
    const lines = code.split('\n');
    const lineNum =
      error.line && error.line >= 1 && error.line <= lines.length ? error.line : 1;
    const originalLine = lines[lineNum - 1] ?? '';

    const headline = this.buildRuntimeHeadline(code, error, lineNum, originalLine);
    const matchedId = this.classifyRuntimeErrorId(error, originalLine, code);
    const runtimePenalty = RUNTIME_ERRORS_CHARGED ? UNCLASSIFIED_BLOCK_PENALTY : 0;

    if (matchedId) {
      const rec = this.directoryLookup.get(matchedId);
      if (rec) {
        return {
          kind: 'directory_match',
          record: rec,
          decision: 'warn',
          penalty: RUNTIME_ERRORS_CHARGED ? (rec.penalty ?? rec.levels.standard.penalty ?? 0) : 0,
          line: lineNum,
          correctedCode: null,
          diff: null,
          message: headline,
          shouldRun: false,
          isRuntime: true,
        };
      }
    }

    return {
      kind: 'unresolved',
      line: lineNum,
      errorSignature: buildErrorSignature(error),
      message: headline,
      aiHint: null,
      penalty: runtimePenalty,
      budgetExhausted: false,
      shouldRun: false,
      isRuntime: true,
    };
  }

  private buildRuntimeHeadline(
    code: string,
    error: PythonParseError,
    lineNum: number,
    _originalLine: string
  ): string {
    const type = error.errorType;
    const msg = error.message;

    if (type === 'ZeroDivisionError') {
      return MESSAGES.runtime.zeroDivision(lineNum, code);
    }
    if (type === 'NameError') {
      const m = /name '([^']+)' is not defined/.exec(msg);
      const name = m?.[1] ?? 'that name';
      let suggestion: string | null = null;
      if (name.length > 2) {
        const best = this.findNearestName(code, name);
        const maxD = name.length <= 5 ? 1 : 2;
        if (best && levenshteinDistance(name.toLowerCase(), best.toLowerCase()) <= maxD) {
          suggestion = best;
        }
      }
      return MESSAGES.runtime.nameError(name, lineNum, suggestion, code);
    }
    if (type === 'UnboundLocalError') {
      const m = /(?:local variable|cannot access local variable) '([^']+)'/.exec(msg);
      const name = m?.[1] ?? 'that variable';
      const lines = code.split('\n');
      let assignLine: number | null = null;
      const assignRe = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(?:=|\\+=|-=|\\*=|/=)`);
      for (let idx = lineNum; idx < lines.length; idx++) {
        if (assignRe.test(lines[idx])) {
          assignLine = idx + 1;
          break;
        }
      }
      const hasGlobal = lines.some((l, idx) => idx < lineNum - 1 && /^\S/.test(l) && assignRe.test(l));
      return MESSAGES.runtime.unboundLocal(name, lineNum, assignLine, hasGlobal);
    }
    if (type === 'RecursionError') {
      return MESSAGES.runtime.recursionError(lineNum, code);
    }
    if (type === 'StopIteration') {
      return MESSAGES.runtime.stopIteration(lineNum, code);
    }
    if (type === 'OverflowError') {
      return MESSAGES.runtime.overflowError(lineNum, code);
    }
    if (type === 'IndexError') {
      return MESSAGES.runtime.indexError(lineNum, code);
    }
    if (type === 'KeyError') {
      return MESSAGES.runtime.keyError(msg || null, lineNum, code);
    }
    if (type === 'AttributeError') {
      const m = /has no attribute '([^']+)'/.exec(msg);
      const attr = m?.[1] ?? 'that attribute';
      return MESSAGES.runtime.attributeError('object', attr, null, lineNum, code);
    }
    if (type === 'FileNotFoundError') {
      return MESSAGES.runtime.fileNotFound(lineNum, code);
    }
    if (type === 'ModuleNotFoundError' || type === 'ImportError') {
      return MESSAGES.runtime.moduleNotFound(null, lineNum, code);
    }
    if (type === 'ValueError') {
      if (/invalid literal for int/i.test(msg)) {
        return `int() can't turn that text into a number (line ${lineNum}).`;
      }
      if (/values to unpack/i.test(msg)) {
        return `The number of variables doesn't match the number of values on line ${lineNum}.`;
      }
      return `Something went wrong on line ${lineNum}: ValueError.`;
    }
    if (type === 'TypeError') {
      if (/has no len/i.test(msg)) {
        return `len() counts the items in text or a list, but that value is a number (line ${lineNum}).`;
      }
      if (/concatenate str|unsupported operand type|not supported between instances/i.test(msg)) {
        return `You can't add text and a number with +. Use str() or an f-string (line ${lineNum}).`;
      }
      return `Something went wrong on line ${lineNum}: TypeError.`;
    }
    return `Something went wrong on line ${lineNum}: ${type}.`;
  }

  private classifyRuntimeErrorId(
    error: PythonParseError,
    _lineText: string,
    code: string
  ): string | null {
    const type = error.errorType;
    const msg = error.message;

    if (type === 'NameError') return 'PY-NAMING-005';
    if (type === 'UnboundLocalError') return 'PY-NAMING-006';
    if (type === 'ZeroDivisionError') return 'PY-OTHER-007';
    if (type === 'IndexError') return 'PY-BRACKETS-004';
    if (type === 'KeyError') return 'PY-BRACKETS-005';
    if (type === 'AttributeError') return 'PY-OTHER-008';
    if (type === 'ModuleNotFoundError' || type === 'ImportError') return 'PY-SPELLING-003';
    if (type === 'FileNotFoundError') return 'PY-OTHER-010';
    if (type === 'ValueError') {
      if (/invalid literal for int|could not convert string to float/i.test(msg)) {
        return 'PY-OTHER-006';
      }
      if (/values to unpack/i.test(msg)) {
        return 'PY-OTHER-018';
      }
    }
    if (type === 'TypeError') {
      if (/has no len|not iterable|not subscriptable/i.test(msg)) {
        return 'PY-OTHER-009';
      }
      if (/concatenate str|unsupported operand type|not supported between instances/i.test(msg)) {
        if (/\binput\s*\(/.test(code)) {
          return 'PY-IO_FILES-005';
        }
        return 'PY-OPERATORS-006';
      }
    }
    return null;
  }

  private findNearestName(code: string, missingName: string): string | null {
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
    return best;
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
    // Stage 1: use the oracle's reported line ONLY (no [targetLine, targetLine - 1] window).
    const candidateLines = [targetLine];

    const isSyntaxTrackRecord = (record: ErrorDirectoryRecord): boolean =>
      record.id !== 'PY-SPELLING-002' && record.track !== 'suspicious' && record.track !== 'runtime';

    const tryRecord = (
      record: ErrorDirectoryRecord,
      line: number,
      tokenMatch?: TokenPatternMatch
    ): DirectoryMatchOutcome | null => {
      if (!isSyntaxTrackRecord(record)) return null;
      if (record.id === 'PY-OTHER-032') return null;
      const outcome = this.buildDirectoryOutcome(
        record,
        level,
        code,
        line,
        parseCheck,
        tokenMatch
      );
      const canonicalPenalty = record.penalty ?? record.levels.standard.penalty ?? 0;

      // IndentationError: only indentation records may handle indentation edits.
      if (
        error.errorType === 'IndentationError' ||
        record.category === 'indentation'
      ) {
        if (inferRecordFixType(record) !== 'indent') {
          return null;
        }
        const lines = code.split('\n');
        const hasFollowingCode = lines
          .slice(line)
          .some((l) => l.trim().length > 0 && !l.trim().startsWith('#'));
        if (
          error.errorType === 'IndentationError' &&
          error.message.includes('expected an indented block') &&
          !hasFollowingCode &&
          line >= 2
        ) {
          let headerIdx = line - 2;
          while (
            headerIdx >= 0 &&
            (!lines[headerIdx].trim() || lines[headerIdx].trim().startsWith('#'))
          ) {
            headerIdx -= 1;
          }
          const headerLine = headerIdx >= 0 ? lines[headerIdx] : '';
          if (headerLine.trim().endsWith(':')) {
            const headerIndent = headerLine.match(/^(\s*)/)?.[1] ?? '';
            const indentedLine = `${headerIndent}    ${lines[line - 1].trimStart()}`;
            const candidateCode = [
              ...lines.slice(0, line - 1),
              indentedLine,
              ...lines.slice(line),
            ].join('\n');
            if (parseCheck(candidateCode).ok) {
              const policy = record.levels[level];
              const canRun = policy.decision !== 'refuse';
              return {
                ...outcome,
                decision: canRun ? 'warn' : 'refuse',
                penalty: canonicalPenalty,
                correctedCode: candidateCode,
                diff: { line, before: lines[line - 1], after: indentedLine },
                shouldRun: canRun,
                message:
                  outcome.message ??
                  record.explain ??
                  `Line ${line}: Missing indentation after the block header above.`,
              };
            }
          }
        }

        return {
          ...outcome,
          decision: 'refuse',
          penalty: canonicalPenalty,
          shouldRun: false,
          message:
            outcome.message ??
            record.explain ??
            `Line ${line}: Missing indentation after the block header above.`,
        };
      }

      // Don't strip ':' from a misspelled block header when the next line is indented
      if (record.id === 'PY-COLON-002') {
        const lines = code.split('\n');
        const curIndent = (lines[line - 1] ?? '').match(/^(\s*)/)?.[1].length ?? 0;
        const nextLine = lines.slice(line).find((l) => l.trim().length > 0);
        const nextIndent = nextLine ? (nextLine.match(/^(\s*)/)?.[1].length ?? 0) : 0;
        if (nextIndent > curIndent) {
          return null;
        }
      }

      if (this.isVerifiedFix(outcome.correctedCode, line, error, parseCheck)) {
        // Universal consistency rule: a directory entry may label a verified edit
        // ONLY if its fix_type equals the edit's mechanical type.
        if (outcome.diff) {
          const editType = inferEditFixType(outcome.diff);
          const recType = inferRecordFixType(record);
          if (recType !== null && recType !== editType) {
            return null;
          }
          if (!SHOW_DIRECTORY_EXPLANATIONS) {
            return {
              ...outcome,
              message: describeEditMechanically(outcome.diff),
            };
          }
        }
        return outcome;
      }

      // Path (b): refuse entry with matching oracle error signature (no verified auto-fix)
      if (record.detect_type === 'syntax_error_message' && outcome.decision === 'refuse' && !outcome.correctedCode) {
        return {
          ...outcome,
          decision: 'refuse',
          penalty: canonicalPenalty,
          shouldRun: false,
        };
      }

      return null;
    };

    // 1. Regex match ONLY at targetLine, using masked strings/comments
    for (const lineNum of candidateLines) {
      const maskedLine = maskedLines[lineNum - 1] ?? '';
      for (const record of this.regexRecords) {
        if (!isSyntaxTrackRecord(record)) continue;
        const re = compileRegex(record.detect_match);
        if (!re || !re.test(maskedLine)) continue;
        const verified = tryRecord(record, lineNum);
        if (verified) return verified;
      }
    }

    // 2. Token pattern match at targetLine
    const tokens = tokenizePython(code);
    for (const lineNum of candidateLines) {
      for (const record of this.tokenRecords) {
        if (!isSyntaxTrackRecord(record)) continue;
        const tm = matchTokenPattern(record, tokens, lineNum);
        if (!tm) continue;
        const verified = tryRecord(record, tm.line, tm);
        if (verified) return verified;
      }
    }

    // 3. Syntax error message match at targetLine (Path b)
    const fullErrorText = `${error.errorType}: ${error.message}\n${error.rawTraceback}`;
    for (const record of this.syntaxMessageRecords) {
      if (!isSyntaxTrackRecord(record)) continue;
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
      penalty: record.penalty ?? policy.penalty ?? 0,
      line,
      correctedCode: fix.correctedCode,
      diff: fix.diff,
      message,
      shouldRun: canExecuteCorrected,
    };
  }
}
