import {
  PYTHON_CORE_BUILTINS,
  PYTHON_KEYWORDS,
  levenshteinDistance,
} from './tokenizer';
import type { GenericRepairOutcome, ParseCheckFn } from './types';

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

function generateCandidates(failingLine: string): RepairCandidate[] {
  const candidates: RepairCandidate[] = [];
  const seen = new Set<string>([failingLine]);

  const add = (editCost: number, description: string, fixedLine: string) => {
    if (!seen.has(fixedLine)) {
      seen.add(fixedLine);
      candidates.push({ editCost, description, fixedLine });
    }
  };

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

  const { codePart, commentPart } = splitCodeAndComment(failingLine);
  const trimmedCode = codePart.replace(/\s+$/, '');
  const trailingWs = codePart.slice(trimmedCode.length);

  // 3. Insert or delete one colon (cost 1)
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

  // 4. Insert or delete one bracket (cost 1)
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
  // never rename <= 2 chars; max distance 1 for <= 5 chars, 2 for > 5 chars.
  // Never flag valid keywords, core built-ins, or defined names.
  const builtinSet = new Set<string>(PYTHON_CORE_BUILTINS);
  identRegex.lastIndex = 0;
  while ((match = identRegex.exec(codePart)) !== null) {
    const word = match[0];
    if (word.length <= 2) continue;
    if (PYTHON_KEYWORDS.has(word) || builtinSet.has(word)) continue;
    const maxDist = word.length <= 5 ? 1 : 2;
    const start = match.index;
    const end = start + word.length;
    for (const target of ALL_KEYWORDS_AND_BUILTINS) {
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
  const candidates = generateCandidates(originalLine);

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
