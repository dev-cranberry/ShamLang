import {
  PYTHON_CORE_BUILTINS,
  PYTHON_KEYWORDS,
  levenshteinDistance,
  type PyToken,
} from './tokenizer';
import type { ErrorDirectoryRecord } from './types';

export interface TokenPatternMatch {
  line: number;
  start: number;
  end: number;
  matchedText: string;
  replacement?: string;
}

const CASE_KEYWORD_MAP: Record<string, string> = {
  If: 'if',
  Else: 'else',
  Elif: 'elif',
  For: 'for',
  While: 'while',
  Def: 'def',
  Return: 'return',
  Print: 'print',
  true: 'True',
  false: 'False',
  none: 'None',
};

const SPELLING_001_TARGETS = [...PYTHON_KEYWORDS, 'print'];
const SPELLING_002_TARGETS = ['input', 'len', 'range', 'int', 'str', 'float', 'list', 'type'];
const UK_TO_US_ATTRS: Record<string, string> = {
  colour: 'color',
  pencolour: 'pencolor',
  fillcolour: 'fillcolor',
  centre: 'center',
  capitalise: 'capitalize',
  serialise: 'serialize',
  deserialise: 'deserialize',
};

function lineTokens(tokens: PyToken[], targetLine: number | null): PyToken[] {
  const nonNewline = tokens.filter((t) => t.kind !== 'NEWLINE');
  if (targetLine === null) return nonNewline;
  const onLine = nonNewline.filter((t) => t.line === targetLine);
  return onLine.length > 0 ? onLine : nonNewline;
}

function findClosestWord(word: string, candidates: readonly string[], maxDist: number): string | null {
  if (PYTHON_KEYWORDS.has(word) || candidates.includes(word)) return null;
  let best: string | null = null;
  let bestDist = maxDist + 1;
  const lower = word.toLowerCase();

  for (const cand of candidates) {
    if (cand.toLowerCase() === lower && cand !== word) {
      return cand;
    }
    const d = levenshteinDistance(lower, cand.toLowerCase());
    if (d > 0 && d <= maxDist && d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return best;
}

function collectDefinedNames(tokens: PyToken[]): Set<string> {
  const defined = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const next = tokens[i + 1];
    if (t.kind === 'NAME' && next?.kind === 'OP' && next.value === '=') {
      defined.add(t.value);
    }
    if (t.kind === 'KEYWORD' && (t.value === 'def' || t.value === 'class') && next?.kind === 'NAME') {
      defined.add(next.value);
    }
    if (t.kind === 'KEYWORD' && t.value === 'for' && next?.kind === 'NAME') {
      defined.add(next.value);
    }
  }
  return defined;
}

/**
 * Evaluates a `token_pattern` directory record against tokenized Python code.
 */
export function matchTokenPattern(
  record: ErrorDirectoryRecord,
  tokens: PyToken[],
  targetLine: number | null
): TokenPatternMatch | null {
  const lt = lineTokens(tokens, targetLine);
  if (lt.length === 0) return null;

  switch (record.id) {
    case 'PY-OPERATORS-001': {
      // (IF|ELIF|WHILE) NAME OP('=') (NUMBER|STRING|NAME)
      for (let i = 0; i + 3 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        const c = lt[i + 2];
        const d = lt[i + 3];
        if (
          a.kind === 'KEYWORD' &&
          (a.value === 'if' || a.value === 'elif' || a.value === 'while') &&
          b.kind === 'NAME' &&
          c.kind === 'OP' &&
          c.value === '=' &&
          (d.kind === 'NUMBER' || d.kind === 'STRING' || d.kind === 'NAME')
        ) {
          return { line: c.line, start: c.start, end: c.end, matchedText: '=', replacement: '==' };
        }
      }
      return null;
    }

    case 'PY-KEYWORDS-002': {
      for (const t of lt) {
        if (t.kind === 'NAME' && t.value in CASE_KEYWORD_MAP) {
          return {
            line: t.line,
            start: t.start,
            end: t.end,
            matchedText: t.value,
            replacement: CASE_KEYWORD_MAP[t.value],
          };
        }
      }
      return null;
    }

    case 'PY-SPELLING-001': {
      const defined = collectDefinedNames(tokens);
      for (let i = 0; i < lt.length; i++) {
        const t = lt[i];
        if (t.kind !== 'NAME' || defined.has(t.value)) continue;
        const prev = lt[i - 1];
        if (prev?.kind === 'OP' && prev.value === '.') continue;
        const closest = findClosestWord(t.value, SPELLING_001_TARGETS, 2);
        if (closest) {
          return { line: t.line, start: t.start, end: t.end, matchedText: t.value, replacement: closest };
        }
      }
      return null;
    }

    case 'PY-SPELLING-002': {
      const defined = collectDefinedNames(tokens);
      for (let i = 0; i + 1 < lt.length; i++) {
        const t = lt[i];
        const next = lt[i + 1];
        if (
          t.kind === 'NAME' &&
          !defined.has(t.value) &&
          next.kind === 'OP' &&
          next.value === '('
        ) {
          const closest = findClosestWord(t.value, SPELLING_002_TARGETS, 2);
          if (closest) {
            return { line: t.line, start: t.start, end: t.end, matchedText: t.value, replacement: closest };
          }
        }
      }
      return null;
    }

    case 'PY-NAMING-002': {
      // NAME NAME OP('=')
      for (let i = 0; i + 2 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        const c = lt[i + 2];
        if (a.kind === 'NAME' && b.kind === 'NAME' && c.kind === 'OP' && c.value === '=') {
          return {
            line: a.line,
            start: a.start,
            end: b.end,
            matchedText: `${a.value} ${b.value}`,
            replacement: `${a.value}_${b.value}`,
          };
        }
      }
      return null;
    }

    case 'PY-NAMING-003': {
      // NAME OP('-') NAME OP('=')
      for (let i = 0; i + 3 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        const c = lt[i + 2];
        const d = lt[i + 3];
        if (
          a.kind === 'NAME' &&
          b.kind === 'OP' &&
          b.value === '-' &&
          c.kind === 'NAME' &&
          d.kind === 'OP' &&
          d.value === '='
        ) {
          return {
            line: a.line,
            start: a.start,
            end: c.end,
            matchedText: `${a.value}-${c.value}`,
            replacement: `${a.value}_${c.value}`,
          };
        }
      }
      return null;
    }

    case 'PY-NAMING-004': {
      // KEYWORD OP('=')
      for (let i = 0; i + 1 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        if (a.kind === 'KEYWORD' && b.kind === 'OP' && b.value === '=') {
          return {
            line: a.line,
            start: a.start,
            end: a.end,
            matchedText: a.value,
            replacement: `${a.value}_var`,
          };
        }
      }
      return null;
    }

    case 'PY-OPERATORS-003': {
      // (NUMBER|NAME) OP('^') NUMBER
      for (let i = 0; i + 2 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        const c = lt[i + 2];
        if (
          (a.kind === 'NUMBER' || a.kind === 'NAME') &&
          b.kind === 'OP' &&
          b.value === '^' &&
          c.kind === 'NUMBER'
        ) {
          return { line: b.line, start: b.start, end: b.end, matchedText: '^', replacement: '**' };
        }
      }
      return null;
    }

    case 'PY-OPERATORS-004': {
      // NUMBER (NAME|OP('('))
      for (let i = 0; i + 1 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        if (
          a.kind === 'NUMBER' &&
          (b.kind === 'NAME' || (b.kind === 'OP' && b.value === '(')) &&
          a.line === b.line
        ) {
          return {
            line: a.line,
            start: a.start,
            end: a.end,
            matchedText: a.value,
            replacement: `${a.value} * `,
          };
        }
      }
      return null;
    }

    case 'PY-OPERATORS-017': {
      // EXPR OP('?') EXPR OP(':') EXPR
      for (let i = 0; i < lt.length; i++) {
        if (lt[i].kind === 'OP' && lt[i].value === '?') {
          return { line: lt[i].line, start: lt[i].start, end: lt[i].end, matchedText: '?' };
        }
      }
      return null;
    }

    case 'PY-OPERATORS-021': {
      // (IF|WHILE) OP('~')
      for (let i = 0; i + 1 < lt.length; i++) {
        if (
          lt[i].kind === 'KEYWORD' &&
          (lt[i].value === 'if' || lt[i].value === 'while') &&
          lt[i + 1].kind === 'OP' &&
          lt[i + 1].value === '~'
        ) {
          return {
            line: lt[i + 1].line,
            start: lt[i + 1].start,
            end: lt[i + 1].end,
            matchedText: '~',
            replacement: 'not ',
          };
        }
      }
      return null;
    }

    case 'PY-COLON-009': {
      // KEYWORD('lambda') NAME+ EXPR without OP(':')
      const lambdaIdx = lt.findIndex((t) => t.kind === 'KEYWORD' && t.value === 'lambda');
      if (lambdaIdx !== -1) {
        const sameLine = lt.filter((t) => t.line === lt[lambdaIdx].line);
        const hasColon = sameLine.some((t) => t.kind === 'OP' && t.value === ':');
        if (!hasColon && sameLine.length >= 3) {
          const param = sameLine[lambdaIdx + 1];
          if (param?.kind === 'NAME') {
            return {
              line: param.line,
              start: param.start,
              end: param.end,
              matchedText: param.value,
              replacement: `${param.value}:`,
            };
          }
        }
      }
      return null;
    }

    case 'PY-BRACKETS-010': {
      // CALLABLE_NAME (STRING|NUMBER|NAME) OP(')') without matching OP('(')
      for (let i = 0; i + 2 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        const c = lt[i + 2];
        if (
          a.kind === 'NAME' &&
          (PYTHON_CORE_BUILTINS as readonly string[]).includes(a.value) &&
          (b.kind === 'STRING' || b.kind === 'NUMBER' || b.kind === 'NAME') &&
          c.kind === 'OP' &&
          c.value === ')'
        ) {
          return {
            line: a.line,
            start: a.start,
            end: a.end,
            matchedText: a.value,
            replacement: `${a.value}(`,
          };
        }
      }
      return null;
    }

    case 'PY-BRACKETS-011': {
      // FUNC_OR_BUILTIN_NAME OP('[') ... OP(']')
      for (let i = 0; i + 1 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        if (
          a.kind === 'NAME' &&
          (PYTHON_CORE_BUILTINS as readonly string[]).includes(a.value) &&
          b.kind === 'OP' &&
          b.value === '['
        ) {
          return { line: b.line, start: b.start, end: b.end, matchedText: '[' };
        }
      }
      return null;
    }

    case 'PY-SPELLING-014': {
      for (let i = 1; i < lt.length; i++) {
        const prev = lt[i - 1];
        const curr = lt[i];
        if (prev.kind === 'OP' && prev.value === '.' && curr.kind === 'NAME' && curr.value in UK_TO_US_ATTRS) {
          return {
            line: curr.line,
            start: curr.start,
            end: curr.end,
            matchedText: curr.value,
            replacement: UK_TO_US_ATTRS[curr.value],
          };
        }
      }
      return null;
    }

    case 'PY-OOP-009': {
      for (const t of lt) {
        if (t.kind === 'NAME' && t.value === 'this') {
          return { line: t.line, start: t.start, end: t.end, matchedText: 'this', replacement: 'self' };
        }
      }
      return null;
    }

    case 'PY-OTHER-028': {
      // NAME NAME OP('(')
      for (let i = 0; i + 2 < lt.length; i++) {
        const a = lt[i];
        const b = lt[i + 1];
        const c = lt[i + 2];
        if (a.kind === 'NAME' && b.kind === 'NAME' && c.kind === 'OP' && c.value === '(' && a.line === b.line) {
          return { line: a.line, start: a.start, end: b.end, matchedText: `${a.value} ${b.value}` };
        }
      }
      return null;
    }

    default:
      return null;
  }
}
