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

const COMMON_STDLIB_MODULES = [
  'math',
  'random',
  'turtle',
  'sys',
  'os',
  'json',
  'time',
  'datetime',
  're',
  'collections',
  'itertools',
  'functools',
  'string',
  'csv',
  'pathlib',
];

const MISSPELLED_MODULE_RECORD: ErrorDirectoryRecord = {
  id: 'PY-SPELLING-003',
  status: 'tested',
  track: 'static',
  category: 'spelling',
  title: 'Importing a misspelled or uninstalled module (ModuleNotFoundError)',
  detect_type: 'syntax_error_message',
  detect_match: 'ModuleNotFoundError',
  interpretation: 'Suggest the closest standard Python module name.',
  penalty: 1,
  levels: {
    gentle: { decision: 'warn' },
    standard: { decision: 'warn' },
    strict: { decision: 'refuse' },
  },
  explain: 'Python could not find that module. Check the spelling of the module name after `import`.',
  wrong_example: 'import turtel',
  right_example: 'import turtle',
  source: 'forgiving-engine',
};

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
    if (PYTHON_KEYWORDS.has(tok.value)) continue;

    const prev = tokens[i - 1];
    const next = tokens[i + 1];

    // Stage 3: check misspelled stdlib module names after `import` / `from`
    // (must run before knownNames.has() since collectDefinedScopeNames records imported names)
    if (prev?.kind === 'KEYWORD' && (prev.value === 'import' || prev.value === 'from')) {
      const modSet = new Set(COMMON_STDLIB_MODULES);
      if (!modSet.has(tok.value)) {
        let bestMod: string | null = null;
        let bestModDist = 3;
        for (const mod of COMMON_STDLIB_MODULES) {
          const d = levenshteinDistance(tok.value.toLowerCase(), mod.toLowerCase());
          if (d > 0 && d <= 2 && d < bestModDist) {
            bestModDist = d;
            bestMod = mod;
          }
        }
        if (bestMod) {
          const lineText = lines[tok.line - 1] ?? '';
          const fixedLine = lineText.replace(
            new RegExp(`\\b${tok.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
            bestMod
          );
          const candidateCode = replaceLineInCode(workingCode, tok.line, fixedLine);
          if (parseCheck(candidateCode).ok) {
            const modPolicy = MISSPELLED_MODULE_RECORD.levels[strictness];
            const canRun = modPolicy.decision !== 'refuse';
            if (canRun) workingCode = candidateCode;
            else hasBlockingUndefined = true;
            outcomes.push({
              kind: 'directory_match',
              record: MISSPELLED_MODULE_RECORD,
              decision: modPolicy.decision,
              penalty: MISSPELLED_MODULE_RECORD.penalty ?? 1,
              line: tok.line,
              correctedCode: canRun ? candidateCode : null,
              diff: { line: tok.line, before: lineText, after: fixedLine },
              message: `${MISSPELLED_MODULE_RECORD.explain} (Did you mean '${bestMod}'?)`,
              shouldRun: canRun,
            });
            continue;
          }
        }
      }
      continue;
    }

    if (knownNames.has(tok.value)) continue;

    // Skip attribute access (obj.attr)
    if (prev?.kind === 'OP' && prev.value === '.') continue;
    // Skip keyword argument names (func(arg=...))
    if (next?.kind === 'OP' && next.value === '=') continue;

    const key = `${tok.line}:${tok.value}`;
    if (reported.has(key)) continue;
    reported.add(key);

    // Name rename rule: never rename names <= 2 chars; max distance 1 for <= 5 chars, 2 for > 5 chars;
    // ties between user-defined names do not auto-rename.
    let best: string | null = null;
    let bestDist = 3;
    let tied = false;
    if (tok.value.length > 2) {
      const maxAllowedDist = tok.value.length <= 5 ? 1 : 2;
      const isUserDefined = (name: string) => defined.has(name);
      for (const cand of knownNames) {
        const d = levenshteinDistance(tok.value.toLowerCase(), cand.toLowerCase());
        if (d > 0 && d <= maxAllowedDist) {
          if (d < bestDist) {
            bestDist = d;
            best = cand;
            tied = false;
          } else if (d === bestDist && cand !== best) {
            if (isUserDefined(cand) && isUserDefined(best!)) {
              tied = true;
            } else if (cand === 'input' || cand === 'print') {
              best = cand;
            }
          }
        }
      }
      if (tied) {
        best = null;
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
          penalty: rec.penalty ?? rec.levels.standard.penalty ?? 0,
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
      message: `Line ${tok.line}: \`${tok.value}\` is never defined. Give it a value before using it.`,
      aiHint: null,
      penalty: 0,
      budgetExhausted: false,
      shouldRun: false,
    });
  }

  return { outcomes, workingCode, hasBlockingUndefined };
}
