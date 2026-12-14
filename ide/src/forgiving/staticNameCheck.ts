import {
  PYTHON_CORE_BUILTINS,
  PYTHON_KEYWORDS,
  levenshteinDistance,
  tokenizePython,
} from './tokenizer';
import type {
  DirectoryMatchOutcome,
  ErrorDirectoryRecord,
  ForgivingOutcome,
  ParseCheckFn,
  StrictnessLevel,
} from './types';
import { replaceLineInCode } from './genericRepair';

const EXTRA_BUILTINS = [
  'all',
  'any',
  'bin',
  'chr',
  'dir',
  'divmod',
  'filter',
  'format',
  'getattr',
  'hasattr',
  'hex',
  'id',
  'issubclass',
  'iter',
  'map',
  'next',
  'oct',
  'ord',
  'pow',
  'repr',
  'reversed',
  'setattr',
  'slice',
  'super',
  'vars',
  'Exception',
  'ValueError',
  'TypeError',
  'KeyError',
  'IndexError',
  'ZeroDivisionError',
  'NameError',
  'RuntimeError',
  'FileNotFoundError',
];

const ALL_BUILTINS = new Set<string>([...PYTHON_CORE_BUILTINS, ...EXTRA_BUILTINS]);

const MISSPELLED_BUILTIN_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SPELLING-002',
  status: 'tested',
  category: 'spelling',
  title: 'Misspelled common built-in function (e.g. inpt, lengh, strng)',
  detect_type: 'token_pattern',
  detect_match: "NAME(edit_distance <= 2 to {'input','len','range','int','str','float','list','type'}) OP('(')",
  interpretation: 'Substitute the closest matching built-in function name.',
  levels: {
    gentle: { decision: 'accept', penalty: 1 },
    standard: { decision: 'warn', penalty: 2 },
    strict: { decision: 'refuse', penalty: 3 },
  },
  explain: 'Built-in functions like print(), input(), len(), range(), and int() must be spelled accurately. A small typo makes Python think you are calling a function that does not exist.',
  wrong_example: 'inpt("Name: ")',
  right_example: 'input("Name: ")',
  source: 'forgiving-engine',
};

/**
 * Collects names defined at module/function/import/loop scope (pyflakes-style).
 */
function collectDefinedScopeNames(code: string): Set<string> {
  const tokens = tokenizePython(code);
  const defined = new Set<string>();

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];

    // Assignment: x = ...
    if (tok.kind === 'NAME' && next?.kind === 'OP' && next.value === '=') {
      defined.add(tok.value);
    }

    // Tuple/comma assignment before '=' on same line: for idx, nm in ... or a, b = ...
    if (tok.kind === 'KEYWORD' && tok.value === 'for') {
      let j = i + 1;
      while (j < tokens.length && !(tokens[j].kind === 'KEYWORD' && tokens[j].value === 'in') && tokens[j].kind !== 'NEWLINE') {
        if (tokens[j].kind === 'NAME') defined.add(tokens[j].value);
        j += 1;
      }
    }

    // def fn(a, b): / class Foo:
    if (tok.kind === 'KEYWORD' && (tok.value === 'def' || tok.value === 'class') && next?.kind === 'NAME') {
      defined.add(next.value);
      if (tok.value === 'def') {
        let j = i + 2;
        while (j < tokens.length && tokens[j].kind !== 'NEWLINE') {
          if (tokens[j].kind === 'OP' && tokens[j].value === ':') break;
          if (tokens[j].kind === 'NAME') {
            const prev = tokens[j - 1];
            if (prev?.kind === 'OP' && (prev.value === '(' || prev.value === ',')) {
              defined.add(tokens[j].value);
            }
          }
          j += 1;
        }
      }
    }

    // import a, b as c / from x import y as z
    if (tok.kind === 'KEYWORD' && tok.value === 'import') {
      let j = i + 1;
      while (j < tokens.length && tokens[j].kind !== 'NEWLINE') {
        if (tokens[j].kind === 'NAME') {
          const after = tokens[j + 1];
          if (after?.kind === 'KEYWORD' && after.value === 'as' && tokens[j + 2]?.kind === 'NAME') {
            defined.add(tokens[j + 2].value);
            j += 2;
          } else {
            defined.add(tokens[j].value);
          }
        }
        j += 1;
      }
    }

    // with ... as x: / except ... as e:
    if (tok.kind === 'KEYWORD' && tok.value === 'as' && next?.kind === 'NAME') {
      defined.add(next.value);
    }
  }

  return defined;
}

/**
 * Checks parsed Python code for undefined names before execution.
 * Proposes a verified rename edit if a near-miss known name exists;
 * otherwise reports that the name is never defined with 0 deduction.
 */
export function checkStaticUndefinedNames(
  code: string,
  parseCheck: ParseCheckFn,
  strictness: StrictnessLevel,
  builtinRecord?: ErrorDirectoryRecord
): { outcomes: ForgivingOutcome[]; workingCode: string; hasBlockingUndefined: boolean } {
  const tokens = tokenizePython(code);
  const defined = collectDefinedScopeNames(code);
  const knownNames = new Set<string>([...ALL_BUILTINS, ...defined]);
  const lines = code.split('\n');

  let workingCode = code;
  const outcomes: ForgivingOutcome[] = [];
  let hasBlockingUndefined = false;
  const reported = new Set<string>();

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.kind !== 'NAME') continue;
    if (PYTHON_KEYWORDS.has(tok.value) || knownNames.has(tok.value)) continue;

    const prev = tokens[i - 1];
    const next = tokens[i + 1];

    // Skip attribute access (obj.attr)
    if (prev?.kind === 'OP' && prev.value === '.') continue;
    // Skip keyword argument names (func(arg=...))
    if (next?.kind === 'OP' && next.value === '=') continue;
    // Skip module name in `from mod import ...`
    if (prev?.kind === 'KEYWORD' && prev.value === 'from') continue;

    const key = `${tok.line}:${tok.value}`;
    if (reported.has(key)) continue;
    reported.add(key);

    // Find closest known name at edit distance <= 2
    let best: string | null = null;
    let bestDist = 3;
    for (const cand of knownNames) {
      const d = levenshteinDistance(tok.value.toLowerCase(), cand.toLowerCase());
      if (d > 0 && d <= 2 && d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }

    const lineText = lines[tok.line - 1] ?? '';
    if (best) {
      const fixedLine = lineText.replace(
        new RegExp(`\\b${tok.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
        best
      );
      const candidateCode = replaceLineInCode(workingCode, tok.line, fixedLine);
      if (parseCheck(candidateCode).ok) {
        const rec = builtinRecord ?? MISSPELLED_BUILTIN_RECORD;
        const policy = rec.levels[strictness];
        const canRun = policy.decision !== 'refuse';
        if (canRun) {
          workingCode = candidateCode;
        } else {
          hasBlockingUndefined = true;
        }
        const matchOutcome: DirectoryMatchOutcome = {
          kind: 'directory_match',
          record: rec,
          decision: policy.decision,
          penalty: rec.levels.standard.penalty,
          line: tok.line,
          correctedCode: canRun ? candidateCode : null,
          diff: { line: tok.line, before: lineText, after: fixedLine },
          message:
            policy.decision === 'accept'
              ? null
              : `${rec.explain} (Did you mean '${best}'?)`,
          shouldRun: canRun,
        };
        outcomes.push(matchOutcome);
        continue;
      }
    }

    hasBlockingUndefined = true;
    outcomes.push({
      kind: 'unresolved',
      line: tok.line,
      errorSignature: `NameError: name '${tok.value}' is not defined`,
      message: `Line ${tok.line}: '${tok.value}' is never defined. Give it a value before using it.`,
      aiHint: null,
      penalty: 0,
      budgetExhausted: false,
      shouldRun: false,
    });
  }

  return { outcomes, workingCode, hasBlockingUndefined };
}
