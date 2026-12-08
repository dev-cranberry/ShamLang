/// <reference lib="webworker" />
import type {
  AnalysisWorkerRequest,
  AnalysisWorkerResponse,
  ToleranceDeviation,
} from './protocol';

const PYTHON_BUILTINS = [
  'print',
  'input',
  'len',
  'range',
  'int',
  'str',
  'float',
  'list',
  'abs',
  'max',
  'min',
  'sum',
  'round',
] as const;

const BUILTIN_SET = new Set<string>(PYTHON_BUILTINS);

const PYTHON_KEYWORDS = new Set<string>([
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

interface Token {
  type: 'ident' | 'punct' | 'newline';
  value: string;
  start: number;
  end: number;
  line: number;
}

/** Tokenizes Python source outside comments and string literals, preserving offsets and line numbers. */
function tokenizeCode(code: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  const n = code.length;

  while (i < n) {
    const ch = code[i];

    if (ch === '\n') {
      tokens.push({ type: 'newline', value: '\n', start: i, end: i + 1, line });
      line += 1;
      i += 1;
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
      continue;
    }

    // Line comment
    if (ch === '#') {
      while (i < n && code[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    // String literal (optionally prefixed with r/u/b/f)
    const isStringPrefix =
      /[rRuUbBfF]/.test(ch) && i + 1 < n && (code[i + 1] === '"' || code[i + 1] === "'");
    if (ch === '"' || ch === "'" || isStringPrefix) {
      if (isStringPrefix) i += 1;
      const quote = code[i];
      const isTriple = code[i + 1] === quote && code[i + 2] === quote;
      i += isTriple ? 3 : 1;

      while (i < n) {
        if (code[i] === '\\') {
          if (i + 1 < n && code[i + 1] === '\n') {
            line += 1;
          }
          i += 2;
          continue;
        }
        if (code[i] === '\n') {
          line += 1;
          if (!isTriple) {
            i += 1;
            break;
          }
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
        i += 1;
      }
      continue;
    }

    // Identifier
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i += 1;
      while (i < n && /[A-Za-z0-9_]/.test(code[i])) {
        i += 1;
      }
      tokens.push({ type: 'ident', value: code.slice(start, i), start, end: i, line });
      continue;
    }

    // Punctuation / operators (track multi-char ==, !=, <=, >=, +=, etc.)
    if (
      i + 1 < n &&
      ((ch === '=' && code[i + 1] === '=') ||
        (ch === '!' && code[i + 1] === '=') ||
        (ch === '<' && code[i + 1] === '=') ||
        (ch === '>' && code[i + 1] === '='))
    ) {
      tokens.push({ type: 'punct', value: code.slice(i, i + 2), start: i, end: i + 2, line });
      i += 2;
      continue;
    }

    tokens.push({ type: 'punct', value: ch, start: i, end: i + 1, line });
    i += 1;
  }

  return tokens;
}

/** Collects user-defined identifiers (defs, classes, imports, assignments, loops, params). */
function collectDefinedNames(tokens: Token[]): Set<string> {
  const defined = new Set<string>();

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type !== 'ident') continue;

    // def name(p1, p2)
    if (tok.value === 'def' && i + 1 < tokens.length && tokens[i + 1].type === 'ident') {
      defined.add(tokens[i + 1].value);
      let j = i + 2;
      if (j < tokens.length && tokens[j].value === '(') {
        j += 1;
        let depth = 1;
        while (j < tokens.length && depth > 0) {
          const t = tokens[j];
          if (t.value === '(') depth += 1;
          else if (t.value === ')') depth -= 1;
          else if (
            depth === 1 &&
            t.type === 'ident' &&
            !PYTHON_KEYWORDS.has(t.value) &&
            (j === 0 || tokens[j - 1].value === '(' || tokens[j - 1].value === ',' || tokens[j - 1].value === '*')
          ) {
            defined.add(t.value);
          }
          j += 1;
        }
      }
      continue;
    }

    // class Name
    if (tok.value === 'class' && i + 1 < tokens.length && tokens[i + 1].type === 'ident') {
      defined.add(tokens[i + 1].value);
      continue;
    }

    // import x / as y
    if ((tok.value === 'import' || tok.value === 'as') && i + 1 < tokens.length && tokens[i + 1].type === 'ident') {
      defined.add(tokens[i + 1].value);
      continue;
    }

    // for x in ...
    if (tok.value === 'for') {
      let j = i + 1;
      while (j < tokens.length && tokens[j].value !== 'in' && tokens[j].type !== 'newline') {
        if (tokens[j].type === 'ident' && !PYTHON_KEYWORDS.has(tokens[j].value)) {
          defined.add(tokens[j].value);
        }
        j += 1;
      }
      continue;
    }

    // Simple assignment target: ident = ...
    if (
      !PYTHON_KEYWORDS.has(tok.value) &&
      i + 1 < tokens.length &&
      tokens[i + 1].type === 'punct' &&
      tokens[i + 1].value === '='
    ) {
      defined.add(tok.value);
    }
  }

  return defined;
}

/** Returns true if strings a and b have Levenshtein edit distance === 1. */
function isEditDistanceOne(a: string, b: string): boolean {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > 1) return false;
  if (a === b) return false;

  let i = 0;
  let j = 0;
  let edits = 0;

  while (i < lenA && j < lenB) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (lenA > lenB) {
        i += 1;
      } else if (lenB > lenA) {
        j += 1;
      } else {
        i += 1;
        j += 1;
      }
    }
  }

  if (i < lenA || j < lenB) {
    edits += 1;
  }

  return edits === 1;
}

function findBuiltinMatch(name: string): string | null {
  for (const builtin of PYTHON_BUILTINS) {
    if (isEditDistanceOne(name, builtin)) {
      return builtin;
    }
  }
  return null;
}

function analyseCode(code: string): {
  deviations: ToleranceDeviation[];
  interpretedCode: string;
} {
  const tokens = tokenizeCode(code);
  const definedNames = collectDefinedNames(tokens);
  const deviations: ToleranceDeviation[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type !== 'ident') continue;

    // Must be called like a function: ident(
    const nextTok = tokens[i + 1];
    if (!nextTok || nextTok.type !== 'punct' || nextTok.value !== '(') {
      continue;
    }

    // Skip method calls (obj.ident()) and def declarations (def ident())
    const prevTok = tokens[i - 1];
    if (prevTok && ((prevTok.type === 'punct' && prevTok.value === '.') || prevTok.value === 'def')) {
      continue;
    }

    if (PYTHON_KEYWORDS.has(tok.value) || BUILTIN_SET.has(tok.value) || definedNames.has(tok.value)) {
      continue;
    }

    const understoodAs = findBuiltinMatch(tok.value);
    if (understoodAs) {
      deviations.push({
        line: tok.line,
        start: tok.start,
        end: tok.end,
        original: tok.value,
        understoodAs,
      });
    }
  }

  if (deviations.length === 0) {
    return { deviations: [], interpretedCode: code };
  }

  // Build interpreted copy without changing line structure.
  let interpretedCode = '';
  let cursor = 0;
  for (const dev of deviations) {
    interpretedCode += code.slice(cursor, dev.start) + dev.understoodAs;
    cursor = dev.end;
  }
  interpretedCode += code.slice(cursor);

  return { deviations, interpretedCode };
}

self.onmessage = (event: MessageEvent<AnalysisWorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'INIT') {
    const reply: AnalysisWorkerResponse = { type: 'READY', languageId: msg.languageId };
    self.postMessage(reply);
    return;
  }

  if (msg.type === 'ANALYSE') {
    try {
      const { deviations, interpretedCode } = analyseCode(msg.code);
      const reply: AnalysisWorkerResponse = {
        type: 'RESULT',
        requestId: msg.requestId,
        deviations,
        interpretedCode,
      };
      self.postMessage(reply);
    } catch (err) {
      const reply: AnalysisWorkerResponse = {
        type: 'ERROR',
        requestId: msg.requestId,
        message: err instanceof Error ? err.message : 'Analysis failed',
      };
      self.postMessage(reply);
    }
  }
};
