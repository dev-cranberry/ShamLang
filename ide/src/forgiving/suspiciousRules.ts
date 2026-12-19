import { tokenizePython, type PyToken } from './tokenizer';
import type { DirectoryMatchOutcome, ErrorDirectoryRecord } from './types';

const SUSP_001_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-001',
  status: 'tested',
  track: 'suspicious',
  category: 'operators',
  title: 'Used =+ instead of +=',
  detect_type: 'token_pattern',
  detect_match: "NAME OP('=') OP('+')",
  interpretation: 'Warn that =+ assigns a positive value instead of adding to the variable (+=).',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: 'In Python, `+=` adds to a variable. Writing `=+` just assigns a positive number and overwrites the old value.',
  wrong_example: 'total = 0\ntotal =+ 5',
  right_example: 'total = 0\ntotal += 5',
  source: 'forgiving-engine',
};

const SUSP_002_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-002',
  status: 'tested',
  track: 'suspicious',
  category: 'operators',
  title: 'Used =- instead of -=',
  detect_type: 'token_pattern',
  detect_match: "NAME OP('=') OP('-')",
  interpretation: 'Warn that =- assigns a negative value instead of subtracting from the variable (-=).',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: 'In Python, `-=` subtracts from a variable. Writing `=-` just assigns a negative number and overwrites the old value.',
  wrong_example: 'total = 0\ntotal =- 5',
  right_example: 'total = 0\ntotal -= 5',
  source: 'forgiving-engine',
};

const SUSP_003_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-003',
  status: 'tested',
  track: 'suspicious',
  category: 'operators',
  title: 'Comparison == used as a standalone statement',
  detect_type: 'token_pattern',
  detect_match: "NEWLINE NAME OP('==') EXPR NEWLINE",
  interpretation: 'Warn that a standalone == comparison does not change anything or assign a value.',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: 'Writing `x == 5` on its own line only checks if they are equal and throws away the result. Did you mean `x = 5` to assign it?',
  wrong_example: 'x = 1\nx == 5',
  right_example: 'x = 5',
  source: 'forgiving-engine',
};

const SUSP_004_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SUSP-004',
  status: 'tested',
  track: 'suspicious',
  category: 'other',
  title: 'Unnecessary semicolon at end of line',
  detect_type: 'token_pattern',
  detect_match: "OP(';') NEWLINE",
  interpretation: 'Warn that Python does not need semicolons at the end of a line.',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: 'Python uses newlines instead of semicolons (`;`) to end statements.',
  wrong_example: 'x = 5;',
  right_example: 'x = 5',
  source: 'forgiving-engine',
};

const SUSP_LIST_COMMA_RECORD: ErrorDirectoryRecord = {
  id: 'PY-OTHER-001',
  status: 'tested',
  track: 'suspicious',
  category: 'other',
  title: 'Missing comma between items in a list or tuple',
  detect_type: 'syntax_error_message',
  detect_match: 'missing comma between adjacent strings',
  interpretation: 'Warn about adjacent string literals inside a list or tuple without a separating comma.',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: 'When you put multiple items inside a list [ ] or tuple ( ), you need a comma between every item.',
  wrong_example: 'colours = ["red" "blue"]\nprint(colours)',
  right_example: 'colours = ["red", "blue"]\nprint(colours)',
  source: 'forgiving-engine',
};

const SUSP_OR_CHECK_RECORD: ErrorDirectoryRecord = {
  id: 'PY-TYPES-001',
  status: 'tested',
  track: 'suspicious',
  category: 'types',
  title: "Broken multi-value check with 'or' (if x == 'a' or 'b':)",
  detect_type: 'token_pattern',
  detect_match: "NAME OP('==') LITERAL KEYWORD('or') LITERAL",
  interpretation: 'Warn that `or` with a bare literal is always truthy.',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: "In Python, `if x == 'a' or 'b':` is always True because `'b'` is non-empty. Write `if x == 'a' or x == 'b':` or `if x in ('a', 'b'):`.",
  wrong_example: "x = 'c'\nif x == 'a' or 'b':\n    print('yes')",
  right_example: "x = 'c'\nif x in ('a', 'b'):\n    print('yes')",
  source: 'forgiving-engine',
};

const SUSP_SHADOW_BUILTIN_RECORD: ErrorDirectoryRecord = {
  id: 'PY-TYPES-005',
  status: 'tested',
  track: 'suspicious',
  category: 'types',
  title: 'Shadowing a built-in function name with a variable (list, str, sum, id)',
  detect_type: 'token_pattern',
  detect_match: "BUILTIN_NAME OP('=')",
  interpretation: 'Warn when a variable shadows a Python built-in function name.',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: 'Avoid naming variables `list`, `str`, `dict`, `sum`, `len`, or `id`, because that hides Python’s built-in function.',
  wrong_example: 'list = [1, 2, 3]',
  right_example: 'items = [1, 2, 3]',
  source: 'forgiving-engine',
};

const SUSP_UNUSED_STR_METHOD_RECORD: ErrorDirectoryRecord = {
  id: 'PY-TYPES-008',
  status: 'tested',
  track: 'suspicious',
  category: 'types',
  title: 'Calling immutable string methods (.replace(), .upper(), .strip()) without assigning the result',
  detect_type: 'token_pattern',
  detect_match: 'NEWLINE NAME DOT (replace|upper|lower|title|strip)',
  interpretation: 'Warn that string methods return a new string and do not modify the original.',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: 'Strings cannot be changed in place. Assign the result back, e.g. `name = name.upper()`.',
  wrong_example: 'name = "ada"\nname.upper()',
  right_example: 'name = "ada"\nname = name.upper()',
  source: 'forgiving-engine',
};

const SUSP_APPEND_ITERABLE_RECORD: ErrorDirectoryRecord = {
  id: 'PY-TYPES-010',
  status: 'tested',
  track: 'suspicious',
  category: 'types',
  title: "Using 'list.append(iterable)' instead of 'list.extend(iterable)'",
  detect_type: 'token_pattern',
  detect_match: "NAME DOT append OP('(') OP('[')",
  interpretation: 'Warn that `.append([...])` nests a list inside the list.',
  penalty: 0,
  levels: { gentle: { decision: 'warn' }, standard: { decision: 'warn' }, strict: { decision: 'warn' } },
  explain: '`.append([1, 2])` adds the whole list as a single nested item. Use `.extend([1, 2])` to add each item.',
  wrong_example: 'nums = [1]\nnums.append([2, 3])',
  right_example: 'nums = [1]\nnums.extend([2, 3])',
  source: 'forgiving-engine',
};

const SHADOW_BUILTINS = new Set(['list', 'str', 'dict', 'set', 'sum', 'len', 'id', 'input', 'print']);
const IMMUTABLE_STR_METHODS = new Set(['replace', 'upper', 'lower', 'title', 'strip', 'lstrip', 'rstrip']);

/**
 * Stage 4 (Suspicious Track): token-stream rules only (strings, comments,
 * and docstrings are invisible). Always returns `warn`, penalty `0`, never blocks.
 */
export function detectSuspiciousPatterns(code: string): DirectoryMatchOutcome[] {
  const tokens = tokenizePython(code);
  const rawLines = code.split('\n');
  const outcomes: DirectoryMatchOutcome[] = [];

  const byLine = new Map<number, PyToken[]>();
  for (const tok of tokens) {
    if (tok.kind === 'NEWLINE') continue;
    const list = byLine.get(tok.line);
    if (list) list.push(tok);
    else byLine.set(tok.line, [tok]);
  }

  for (const [lineNum, lineToks] of byLine.entries()) {
    const rawLine = rawLines[lineNum - 1] ?? '';

    // PY-SUSP-001 & PY-SUSP-002: NAME OP('=') OP('+' | '-') with ZERO whitespace
    for (let i = 0; i + 3 < lineToks.length; i++) {
      const a = lineToks[i];
      const b = lineToks[i + 1];
      const c = lineToks[i + 2];
      if (a.kind === 'NAME' && b.kind === 'OP' && b.value === '=' && c.kind === 'OP' && b.end === c.start) {
        if (c.value === '+') {
          outcomes.push({
            kind: 'directory_match',
            record: SUSP_001_RECORD,
            decision: 'warn',
            penalty: 0,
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
            penalty: 0,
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
        penalty: 0,
        line: lineNum,
        correctedCode: null,
        diff: { line: lineNum, before: rawLine, after: rawLine.replace(/==/, '=') },
        message: SUSP_003_RECORD.explain,
        shouldRun: true,
      });
    }

    // PY-SUSP-004: unnecessary trailing semicolon
    const lastTok = lineToks[lineToks.length - 1];
    if (lastTok && lastTok.kind === 'OP' && lastTok.value === ';') {
      outcomes.push({
        kind: 'directory_match',
        record: SUSP_004_RECORD,
        decision: 'warn',
        penalty: 0,
        line: lineNum,
        correctedCode: null,
        diff: { line: lineNum, before: rawLine, after: rawLine.replace(/;(\s*(?:#.*)?)$/, '$1') },
        message: SUSP_004_RECORD.explain,
        shouldRun: true,
      });
    }

    // PY-OTHER-001: adjacent STRING tokens inside [...] or (...) (missing comma)
    for (let i = 0; i + 1 < lineToks.length; i++) {
      if (lineToks[i].kind === 'STRING' && lineToks[i + 1].kind === 'STRING') {
        const insideListOrTuple = lineToks.slice(0, i).some((t) => t.kind === 'OP' && (t.value === '[' || t.value === '('));
        if (insideListOrTuple) {
          outcomes.push({
            kind: 'directory_match',
            record: SUSP_LIST_COMMA_RECORD,
            decision: 'warn',
            penalty: 0,
            line: lineNum,
            correctedCode: null,
            diff: null,
            message: SUSP_LIST_COMMA_RECORD.explain,
            shouldRun: true,
          });
          break;
        }
      }
    }

    // PY-TYPES-001: NAME OP('==') (STRING|NUMBER) KEYWORD('or') (STRING|NUMBER)
    for (let i = 0; i + 4 < lineToks.length; i++) {
      const [a, b, c, d, e] = [lineToks[i], lineToks[i + 1], lineToks[i + 2], lineToks[i + 3], lineToks[i + 4]];
      if (
        a.kind === 'NAME' &&
        b.kind === 'OP' && b.value === '==' &&
        (c.kind === 'STRING' || c.kind === 'NUMBER') &&
        d.kind === 'KEYWORD' && d.value === 'or' &&
        (e.kind === 'STRING' || e.kind === 'NUMBER')
      ) {
        outcomes.push({
          kind: 'directory_match',
          record: SUSP_OR_CHECK_RECORD,
          decision: 'warn',
          penalty: 0,
          line: lineNum,
          correctedCode: null,
          diff: null,
          message: SUSP_OR_CHECK_RECORD.explain,
          shouldRun: true,
        });
        break;
      }
    }

    // PY-TYPES-005: shadowing a built-in name via assignment
    if (
      lineToks.length >= 3 &&
      lineToks[0].kind === 'NAME' &&
      SHADOW_BUILTINS.has(lineToks[0].value) &&
      lineToks[1].kind === 'OP' &&
      lineToks[1].value === '='
    ) {
      outcomes.push({
        kind: 'directory_match',
        record: SUSP_SHADOW_BUILTIN_RECORD,
        decision: 'warn',
        penalty: 0,
        line: lineNum,
        correctedCode: null,
        diff: null,
        message: SUSP_SHADOW_BUILTIN_RECORD.explain,
        shouldRun: true,
      });
    }

    // PY-TYPES-008: standalone NAME.method(...) for immutable string methods
    if (
      lineToks.length >= 4 &&
      lineToks[0].kind === 'NAME' &&
      lineToks[1].kind === 'OP' && lineToks[1].value === '.' &&
      lineToks[2].kind === 'NAME' && IMMUTABLE_STR_METHODS.has(lineToks[2].value) &&
      lineToks[3].kind === 'OP' && lineToks[3].value === '('
    ) {
      outcomes.push({
        kind: 'directory_match',
        record: SUSP_UNUSED_STR_METHOD_RECORD,
        decision: 'warn',
        penalty: 0,
        line: lineNum,
        correctedCode: null,
        diff: null,
        message: SUSP_UNUSED_STR_METHOD_RECORD.explain,
        shouldRun: true,
      });
    }

    // PY-TYPES-010: NAME.append([...])
    for (let i = 0; i + 4 < lineToks.length; i++) {
      if (
        lineToks[i].kind === 'NAME' &&
        lineToks[i + 1].kind === 'OP' && lineToks[i + 1].value === '.' &&
        lineToks[i + 2].kind === 'NAME' && lineToks[i + 2].value === 'append' &&
        lineToks[i + 3].kind === 'OP' && lineToks[i + 3].value === '(' &&
        lineToks[i + 4].kind === 'OP' && lineToks[i + 4].value === '['
      ) {
        outcomes.push({
          kind: 'directory_match',
          record: SUSP_APPEND_ITERABLE_RECORD,
          decision: 'warn',
          penalty: 0,
          line: lineNum,
          correctedCode: null,
          diff: null,
          message: SUSP_APPEND_ITERABLE_RECORD.explain,
          shouldRun: true,
        });
        break;
      }
    }
  }

  return outcomes;
}
