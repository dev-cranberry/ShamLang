import { tokenizePython, type PyToken } from './tokenizer';
import type { DirectoryMatchOutcome, ErrorDirectoryRecord } from './types';

const SUSP_001_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-001',
  status: 'tested',
  category: 'operators',
  title: 'Used =+ instead of +=',
  detect_type: 'token_pattern',
  detect_match: "NAME OP('=') OP('+')",
  interpretation: 'Warn that =+ assigns a positive value instead of adding to the variable (+=).',
  levels: {
    gentle: { decision: 'warn', penalty: 1 },
    standard: { decision: 'warn', penalty: 1 },
    strict: { decision: 'warn', penalty: 1 },
  },
  explain: 'In Python, `+=` adds to a variable. Writing `=+` just assigns a positive number and overwrites the old value.',
  wrong_example: 'total =+ 5',
  right_example: 'total += 5',
  source: 'forgiving-engine',
};

const SUSP_002_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-002',
  status: 'tested',
  category: 'operators',
  title: 'Used =- instead of -=',
  detect_type: 'token_pattern',
  detect_match: "NAME OP('=') OP('-')",
  interpretation: 'Warn that =- assigns a negative value instead of subtracting from the variable (-=).',
  levels: {
    gentle: { decision: 'warn', penalty: 1 },
    standard: { decision: 'warn', penalty: 1 },
    strict: { decision: 'warn', penalty: 1 },
  },
  explain: 'In Python, `-=` subtracts from a variable. Writing `=-` just assigns a negative number and overwrites the old value.',
  wrong_example: 'total =- 5',
  right_example: 'total -= 5',
  source: 'forgiving-engine',
};

const SUSP_003_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-003',
  status: 'tested',
  category: 'operators',
  title: 'Comparison == used as a standalone statement',
  detect_type: 'token_pattern',
  detect_match: "NEWLINE NAME OP('==') EXPR NEWLINE",
  interpretation: 'Warn that a standalone == comparison does not change anything or assign a value.',
  levels: {
    gentle: { decision: 'warn', penalty: 1 },
    standard: { decision: 'warn', penalty: 1 },
    strict: { decision: 'warn', penalty: 1 },
  },
  explain: 'Writing `x == 5` on its own line only checks if they are equal and throws away the result. Did you mean `x = 5` to assign it?',
  wrong_example: 'x == 5',
  right_example: 'x = 5',
  source: 'forgiving-engine',
};

const SUSP_004_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-004',
  status: 'tested',
  category: 'other',
  title: 'Unnecessary semicolon at end of line',
  detect_type: 'token_pattern',
  detect_match: "OP(';') NEWLINE",
  interpretation: 'Warn that Python does not need semicolons at the end of a line.',
  levels: {
    gentle: { decision: 'warn', penalty: 1 },
    standard: { decision: 'warn', penalty: 1 },
    strict: { decision: 'warn', penalty: 1 },
  },
  explain: 'Python uses newlines instead of semicolons (`;`) to end statements.',
  wrong_example: 'x = 5;',
  right_example: 'x = 5',
  source: 'forgiving-engine',
};

/**
 * Checks syntactically valid code for "valid but suspicious" patterns using
 * the Python token stream (so strings, comments, and docstrings are invisible).
 * Always returns `warn` with a small penalty and never blocks execution.
 */
export function detectSuspiciousPatterns(code: string): DirectoryMatchOutcome[] {
  const tokens = tokenizePython(code);
  const rawLines = code.split('\n');
  const outcomes: DirectoryMatchOutcome[] = [];

  // Group non-newline tokens by 1-based line number
  const byLine = new Map<number, PyToken[]>();
  for (const tok of tokens) {
    if (tok.kind === 'NEWLINE') continue;
    const list = byLine.get(tok.line);
    if (list) list.push(tok);
    else byLine.set(tok.line, [tok]);
  }

  for (const [lineNum, lineToks] of byLine.entries()) {
    const rawLine = rawLines[lineNum - 1] ?? '';

    // PY-SUSP-001 & PY-SUSP-002: NAME OP('=') OP('+' | '-') <expr>
    for (let i = 0; i + 3 < lineToks.length; i++) {
      const a = lineToks[i];
      const b = lineToks[i + 1];
      const c = lineToks[i + 2];
      if (a.kind === 'NAME' && b.kind === 'OP' && b.value === '=' && c.kind === 'OP') {
        if (c.value === '+') {
          outcomes.push({
            kind: 'directory_match',
            record: SUSP_001_RECORD,
            decision: 'warn',
            penalty: 1,
            line: lineNum,
            correctedCode: null,
            diff: { line: lineNum, before: rawLine, after: rawLine.replace(/=\+/, '+=') },
            message: SUSP_001_RECORD.explain,
            shouldRun: true,
          });
        } else if (c.value === '-') {
          outcomes.push({
            kind: 'directory_match',
            record: SUSP_002_RECORD,
            decision: 'warn',
            penalty: 1,
            line: lineNum,
            correctedCode: null,
            diff: { line: lineNum, before: rawLine, after: rawLine.replace(/=-/, '-=') },
            message: SUSP_002_RECORD.explain,
            shouldRun: true,
          });
        }
      }
    }

    // PY-SUSP-003: standalone NAME OP('==') <expr> on its own line
    if (
      lineToks.length >= 3 &&
      lineToks[0].kind === 'NAME' &&
      lineToks[1].kind === 'OP' &&
      lineToks[1].value === '=='
    ) {
      outcomes.push({
        kind: 'directory_match',
        record: SUSP_003_RECORD,
        decision: 'warn',
        penalty: 1,
        line: lineNum,
        correctedCode: null,
        diff: { line: lineNum, before: rawLine, after: rawLine.replace(/==/, '=') },
        message: SUSP_003_RECORD.explain,
        shouldRun: true,
      });
    }

    // PY-SUSP-004: unnecessary trailing semicolon OP(';') at end of line
    const lastTok = lineToks[lineToks.length - 1];
    if (lastTok && lastTok.kind === 'OP' && lastTok.value === ';') {
      outcomes.push({
        kind: 'directory_match',
        record: SUSP_004_RECORD,
        decision: 'warn',
        penalty: 1,
        line: lineNum,
        correctedCode: null,
        diff: { line: lineNum, before: rawLine, after: rawLine.replace(/;(\s*(?:#.*)?)$/, '$1') },
        message: SUSP_004_RECORD.explain,
        shouldRun: true,
      });
    }
  }

  return outcomes;
}
