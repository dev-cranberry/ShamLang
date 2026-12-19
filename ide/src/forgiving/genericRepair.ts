import {
  PYTHON_CORE_BUILTINS,
  PYTHON_KEYWORDS,
  levenshteinDistance,
} from './tokenizer';
import type { GenericRepairOutcome, ParseCheckFn, PythonParseError } from './types';

interface RepairCandidate {
  editCost: number;
  description: string;
  fixedLine: string;
}

const ALL_KEYWORDS_AND_BUILTINS = [...PYTHON_KEYWORDS, ...PYTHON_CORE_BUILTINS];

export function replaceLineInCode(code: string, lineNumber: number, newLine: string): string {
  const lines = code.split('\n');
  if (lineNumber < 1 || lineNumber > lines.length) return code;
  const copy = [...lines];
  copy[lineNumber - 1] = newLine;
  return copy.join('\n');
}

function splitCodeAndComment(line: string): { codePart: string; commentPart: string } {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) {
      return { codePart: line.slice(0, i), commentPart: line.slice(i) };
    }
  }
  return { codePart: line, commentPart: '' };
}

function isInsideStringInCodePart(codePart: string, targetIdx: number): boolean {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < targetIdx && i < codePart.length; i++) {
    const ch = codePart[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
  }
  return inSingle || inDouble;
}

function isInvalidPythonStrayChar(ch: string, codePart: string, idx: number): boolean {
  const code = ch.charCodeAt(0);
  // Zero-width, BOM, control, non-ASCII non-printable
  if (
    code < 0x20 ||
    code === 0x7f ||
    (code >= 0x200b && code <= 0x200f) ||
    code === 0xfeff
  ) {
    return true;
  }
  if (ch === '!' && codePart[idx + 1] !== '=') {
    return true;
  }
  return !/[A-Za-z0-9_\s()[\]{}.,:;+\-*/%=<>|&^~@'"#]/.test(ch);
}

function generateCandidates(failingLine: string, error?: PythonParseError): RepairCandidate[] {
  const candidates: RepairCandidate[] = [];
  const seen = new Set<string>([failingLine]);

  const add = (editCost: number, description: string, fixedLine: string) => {
    if (!seen.has(fixedLine)) {
      seen.add(fixedLine);
      candidates.push({ editCost, description, fixedLine });
    }
  };

  const errMsg = error?.message ?? '';
  const isBracketError =
    /does not match opening parenthesis|was never closed|unmatched/i.test(errMsg);
  const isColonAllowed =
    !isBracketError &&
    (!error || /expected ':'|invalid syntax/i.test(errMsg));

  const { codePart, commentPart } = splitCodeAndComment(failingLine);

  // 0. Stray or invalid character outside strings & comments (cost 1)
  const isStrayCharErr =
    /unexpected character after line continuation character|invalid.*character|non-printable/i.test(
      errMsg
    );
  if (error?.col != null && error.col >= 1) {
    const colIndices: number[] = [];
    if (/unexpected character after line continuation character/i.test(errMsg) && error.col >= 2) {
      colIndices.push(error.col - 2);
    }
    colIndices.push(error.col - 1);
    for (const idx of colIndices) {
      if (idx >= 0 && idx < codePart.length && !isInsideStringInCodePart(codePart, idx)) {
        const ch = codePart[idx];
        const allow =
          isStrayCharErr ||
          (/invalid syntax/i.test(errMsg) && isInvalidPythonStrayChar(ch, codePart, idx));
        if (allow) {
          add(
            1,
            `Remove extra stray character '${ch}'`,
            `${codePart.slice(0, idx)}${codePart.slice(idx + 1)}${commentPart}`
          );
        }
      }
    }
  }

  // 1. Smart quotes -> straight quotes (cost 1)
  if (/[\u201c\u201d\u2018\u2019]/.test(failingLine)) {
    const fixed = failingLine
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2018\u2019]/g, "'");
    add(1, 'Replace smart quotes with straight quotes', fixed);
  }

  // 2. Fix keyword/builtin casing (cost 1)
  const identRegex = /\b[A-Za-z_][A-Za-z0-9_]*\b/g;
  let match: RegExpExecArray | null;
  while ((match = identRegex.exec(failingLine)) !== null) {
    const word = match[0];
    const start = match.index;
    const end = start + word.length;
    for (const target of ALL_KEYWORDS_AND_BUILTINS) {
      if (word !== target && word.toLowerCase() === target.toLowerCase()) {
        add(
          1,
          `Fix casing of '${word}' to '${target}'`,
          failingLine.slice(0, start) + target + failingLine.slice(end)
        );
      }
    }
  }

  const trimmedCode = codePart.replace(/\s+$/, '');
  const trailingWs = codePart.slice(trimmedCode.length);

  // 3. Insert or delete one colon (only when error concerns a block header or missing ':')
  if (isColonAllowed) {
    if (!trimmedCode.endsWith(':')) {
      add(1, "Insert missing ':'", `${trimmedCode}:${trailingWs}${commentPart}`);
    }
    for (let i = 0; i < codePart.length; i++) {
      if (codePart[i] === ':') {
        add(
          1,
          "Remove extra ':'",
          `${codePart.slice(0, i)}${codePart.slice(i + 1)}${commentPart}`
        );
      }
    }
  }

  // 4. Replace mismatched bracket, or insert/delete one bracket (cost 1)
  const mismatchMatch =
    /closing parenthesis '([)\]}])' does not match opening parenthesis '([(\[{])'/.exec(errMsg);
  if (mismatchMatch) {
    const [, badClose, openBr] = mismatchMatch;
    const expectedClose = openBr === '(' ? ')' : openBr === '[' ? ']' : '}';
    for (let i = codePart.length - 1; i >= 0; i--) {
      if (codePart[i] === badClose) {
        add(
          1,
          `Replace '${badClose}' with '${expectedClose}'`,
          `${codePart.slice(0, i)}${expectedClose}${codePart.slice(i + 1)}${commentPart}`
        );
        break;
      }
    }
  }
  const openBrackets = ['(', '[', '{'];
  const closeBrackets = [')', ']', '}'];
  for (const ch of closeBrackets) {
    add(1, `Insert missing '${ch}'`, `${trimmedCode}${ch}${trailingWs}${commentPart}`);
  }
  for (let i = 0; i < codePart.length; i++) {
    const ch = codePart[i];
    if (openBrackets.includes(ch) || closeBrackets.includes(ch)) {
      add(
        1,
        `Remove extra '${ch}'`,
        `${codePart.slice(0, i)}${codePart.slice(i + 1)}${commentPart}`
      );
    }
  }
  // Try inserting an opening '(' before a closing ')' if unbalanced
  const parenMatch = /^(\s*[A-Za-z_][A-Za-z0-9_]*)\s+(.+)\)$/.exec(trimmedCode);
  if (parenMatch) {
    add(
      1,
      "Insert missing '('",
      `${parenMatch[1]}(${parenMatch[2]})${trailingWs}${commentPart}`
    );
  }

  // 5. Insert or delete one quote (cost 1)
  for (const q of ['"', "'"]) {
    add(1, `Insert missing '${q}'`, `${trimmedCode}${q}${trailingWs}${commentPart}`);
    for (let i = 0; i < codePart.length; i++) {
      if (codePart[i] === q) {
        add(
          1,
          `Remove extra '${q}'`,
          `${codePart.slice(0, i)}${codePart.slice(i + 1)}${commentPart}`
        );
      }
    }
  }

  // 6. Replace near-miss word with keyword/builtin within distance limits:
  // Statement-start keywords allow distance <= 2 (< word.length) so jumbled
  // keywords like `fro`, `whlie`, `retrun`, `improt`, `esle` are verified by re-parsing.
  // Never flag valid keywords, core built-ins, or defined names.
  const builtinSet = new Set<string>(PYTHON_CORE_BUILTINS);
  const statementKeywords = [
    'if', 'elif', 'else', 'for', 'while', 'def', 'class', 'return',
    'import', 'from', 'try', 'except', 'finally', 'with', 'pass',
    'break', 'continue', 'lambda', 'print',
  ];
  identRegex.lastIndex = 0;
  let isFirstWord = true;
  while ((match = identRegex.exec(codePart)) !== null) {
    const word = match[0];
    const first = isFirstWord;
    isFirstWord = false;
    if (word.length <= 2) continue;
    if (PYTHON_KEYWORDS.has(word) || builtinSet.has(word)) continue;
    const maxDist = first ? Math.min(2, word.length - 1) : word.length <= 5 ? 1 : 2;
    const start = match.index;
    const end = start + word.length;
    const targets = first ? [...statementKeywords, ...ALL_KEYWORDS_AND_BUILTINS] : ALL_KEYWORDS_AND_BUILTINS;
    for (const target of targets) {
      if (target === word) continue;
      const dist = levenshteinDistance(word.toLowerCase(), target.toLowerCase());
      if (dist >= 1 && dist <= maxDist) {
        add(
          dist,
          `Replace '${word}' with '${target}'`,
          failingLine.slice(0, start) + target + failingLine.slice(end)
        );
      }
    }
  }

  candidates.sort((a, b) => a.editCost - b.editCost);
  return candidates;
}

export function isRepairAccepted(
  candidateCode: string,
  targetLine: number,
  parseCheck: ParseCheckFn,
  allowPartialProgress = false
): boolean {
  const check = parseCheck(candidateCode);
  if (check.ok) return true;
  if (!allowPartialProgress) return false;
  return check.error.line !== null && check.error.line > targetLine;
}

export const GENERIC_REPAIR_PENALTY = 2;
export const DEFAULT_REPAIR_BUDGET_MS = 250;

export interface GenericRepairAttemptOptions {
  budgetMs?: number;
  now?: () => number;
  error?: PythonParseError;
}

export type GenericRepairSearchResult =
  | { status: 'found'; outcome: GenericRepairOutcome }
  | { status: 'exhausted' }
  | { status: 'budget_exhausted' };

export function attemptGenericRepairWithBudget(
  code: string,
  failingLineNumber: number,
  parseCheck: ParseCheckFn,
  allowPartialProgress = false,
  options: GenericRepairAttemptOptions = {}
): GenericRepairSearchResult {
  const lines = code.split('\n');
  if (failingLineNumber < 1 || failingLineNumber > lines.length) {
    return { status: 'exhausted' };
  }

  const budgetMs = options.budgetMs ?? DEFAULT_REPAIR_BUDGET_MS;
  const now = options.now ?? (() => performance.now());
  const startTime = now();

  const originalLine = lines[failingLineNumber - 1];
  const candidates = generateCandidates(originalLine, options.error);

  for (const cand of candidates) {
    if (now() - startTime >= budgetMs) {
      return { status: 'budget_exhausted' };
    }
    const candidateCode = replaceLineInCode(code, failingLineNumber, cand.fixedLine);
    if (isRepairAccepted(candidateCode, failingLineNumber, parseCheck, allowPartialProgress)) {
      return {
        status: 'found',
        outcome: {
          kind: 'generic_repair',
          line: failingLineNumber,
          promptTitle: 'Did you mean this?',
          description: cand.description,
          editCost: cand.editCost,
          penalty: GENERIC_REPAIR_PENALTY,
          correctedCode: candidateCode,
          diff: {
            line: failingLineNumber,
            before: originalLine,
            after: cand.fixedLine,
          },
          shouldRun: false,
        },
      };
    }
  }

  return { status: 'exhausted' };
}

/**
 * Attempts small mechanical repairs on the failing line and returns the
 * smallest-edit repair that makes the full program parse cleanly (or advances
 * past the failing line when allowPartialProgress is true).
 */
export function attemptGenericRepair(
  code: string,
  failingLineNumber: number,
  parseCheck: ParseCheckFn,
  allowPartialProgress = false,
  options: GenericRepairAttemptOptions = {}
): GenericRepairOutcome | null {
  const result = attemptGenericRepairWithBudget(
    code,
    failingLineNumber,
    parseCheck,
    allowPartialProgress,
    options
  );
  return result.status === 'found' ? result.outcome : null;
}
