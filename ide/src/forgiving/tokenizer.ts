export const PYTHON_KEYWORDS = new Set<string>([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

export const PYTHON_CORE_BUILTINS = [
  'print',
  'input',
  'len',
  'range',
  'int',
  'str',
  'float',
  'bool',
  'list',
  'dict',
  'set',
  'tuple',
  'abs',
  'max',
  'min',
  'sum',
  'round',
  'open',
  'type',
  'isinstance',
  'enumerate',
  'zip',
  'sorted',
] as const;

export type PyTokenKind = 'KEYWORD' | 'NAME' | 'NUMBER' | 'STRING' | 'OP' | 'NEWLINE';

export interface PyToken {
  kind: PyTokenKind;
  value: string;
  line: number;
  start: number;
  end: number;
}

const MULTI_CHAR_OPS = [
  '**=',
  '//=',
  '>>=',
  '<<=',
  '...',
  '**',
  '//',
  '==',
  '!=',
  '<=',
  '>=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '->',
  ':=',
  '<<',
  '>>',
];

/**
 * Tokenizes Python source code into KEYWORD, NAME, NUMBER, STRING, OP, and NEWLINE tokens,
 * preserving 1-based line numbers and 0-based character offsets.
 */
export function tokenizePython(code: string): PyToken[] {
  const tokens: PyToken[] = [];
  let i = 0;
  let line = 1;
  const n = code.length;

  while (i < n) {
    const ch = code[i];

    if (ch === '\n') {
      tokens.push({ kind: 'NEWLINE', value: '\n', line, start: i, end: i + 1 });
      line += 1;
      i += 1;
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
      continue;
    }

    if (ch === '#') {
      while (i < n && code[i] !== '\n') i += 1;
      continue;
    }

    // String literal (including optional prefix r/u/b/f and smart quotes)
    const isPrefix =
      /[rRuUbBfF]/.test(ch) &&
      i + 1 < n &&
      (code[i + 1] === '"' ||
        code[i + 1] === "'" ||
        code[i + 1] === '\u201c' ||
        code[i + 1] === '\u2018');

    if (
      ch === '"' ||
      ch === "'" ||
      ch === '\u201c' ||
      ch === '\u2018' ||
      isPrefix
    ) {
      const start = i;
      if (isPrefix) i += 1;
      const openQuote = code[i];
      const closeQuote =
        openQuote === '\u201c'
          ? '\u201d'
          : openQuote === '\u2018'
            ? '\u2019'
            : openQuote;
      const isTriple = code[i + 1] === openQuote && code[i + 2] === openQuote;
      i += isTriple ? 3 : 1;

      while (i < n) {
        if (code[i] === '\\') {
          if (i + 1 < n && code[i + 1] === '\n') line += 1;
          i += 2;
          continue;
        }
        if (code[i] === '\n') {
          if (!isTriple) {
            break;
          }
          line += 1;
          i += 1;
          continue;
        }
        if (isTriple) {
          if (code[i] === closeQuote && code[i + 1] === closeQuote && code[i + 2] === closeQuote) {
            i += 3;
            break;
          }
        } else if (code[i] === closeQuote || code[i] === openQuote) {
          i += 1;
          break;
        }
        i += 1;
      }

      tokens.push({ kind: 'STRING', value: code.slice(start, i), line, start, end: i });
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < n && /[0-9]/.test(code[i + 1]))) {
      const start = i;
      i += 1;
      while (i < n && /[0-9a-zA-Z_.]/.test(code[i])) {
        i += 1;
      }
      tokens.push({ kind: 'NUMBER', value: code.slice(start, i), line, start, end: i });
      continue;
    }

    // Identifier / keyword
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i += 1;
      while (i < n && /[A-Za-z0-9_]/.test(code[i])) {
        i += 1;
      }
      const value = code.slice(start, i);
      tokens.push({
        kind: PYTHON_KEYWORDS.has(value) ? 'KEYWORD' : 'NAME',
        value,
        line,
        start,
        end: i,
      });
      continue;
    }

    // Multi-character operators
    let matchedOp: string | null = null;
    for (const op of MULTI_CHAR_OPS) {
      if (code.startsWith(op, i)) {
        matchedOp = op;
        break;
      }
    }
    if (matchedOp) {
      tokens.push({
        kind: 'OP',
        value: matchedOp,
        line,
        start: i,
        end: i + matchedOp.length,
      });
      i += matchedOp.length;
      continue;
    }

    // Single-character operator / punctuation
    tokens.push({ kind: 'OP', value: ch, line, start: i, end: i + 1 });
    i += 1;
  }

  return tokens;
}

/** Computes Levenshtein edit distance between two strings. */
/**
 * Optimal String Alignment (Damerau-Levenshtein) distance:
 * adjacent character swaps count as 1 edit.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }

  return dp[m][n];
}

export function isAnagram(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return a.toLowerCase().split('').sort().join('') === b.toLowerCase().split('').sort().join('');
}

/**
 * Replaces the contents of string literals (including f-strings and triple-quoted
 * strings) and # comments with spaces, preserving quotes and newlines so line
 * numbers and offsets remain identical.
 */
export function maskStringsAndComments(code: string): string {
  const out = code.split('');
  let i = 0;
  const n = code.length;

  while (i < n) {
    const ch = code[i];

    if (ch === '#') {
      while (i < n && code[i] !== '\n') {
        out[i] = ' ';
        i += 1;
      }
      continue;
    }

    const isPrefix =
      /[rRuUbBfF]/.test(ch) && i + 1 < n && (code[i + 1] === '"' || code[i + 1] === "'");
    if (ch === '"' || ch === "'" || isPrefix) {
      if (isPrefix) i += 1;
      const quote = code[i];
      const isTriple = code[i + 1] === quote && code[i + 2] === quote;
      i += isTriple ? 3 : 1;

      while (i < n) {
        if (code[i] === '\\') {
          out[i] = ' ';
          if (i + 1 < n && code[i + 1] !== '\n') {
            out[i + 1] = ' ';
          }
          i += 2;
          continue;
        }
        if (code[i] === '\n') {
          if (!isTriple) break;
          i += 1;
          continue;
        }
        if (isTriple) {
          if (code[i] === quote && code[i + 1] === quote && code[i + 2] === quote) {
            i += 3;
            break;
          }
        } else if (code[i] === quote) {
          i += 1;
          break;
        }
        out[i] = ' ';
        i += 1;
      }
      continue;
    }

    i += 1;
  }

  return out.join('');
}
