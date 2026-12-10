import { attemptGenericRepair, replaceLineInCode } from './genericRepair';
import type { TokenPatternMatch } from './tokenPatternMatcher';
import type { ErrorDirectoryRecord, LineDiff, ParseCheckFn } from './types';

export interface DirectoryFixResult {
  correctedCode: string | null;
  diff: LineDiff | null;
}

function tryLineFix(
  code: string,
  lineNumber: number,
  fixedLine: string,
  _parseCheck: ParseCheckFn
): DirectoryFixResult | null {
  const lines = code.split('\n');
  if (lineNumber < 1 || lineNumber > lines.length) return null;
  const originalLine = lines[lineNumber - 1];
  if (fixedLine === originalLine) return null;

  const candidate = replaceLineInCode(code, lineNumber, fixedLine);
  return {
    correctedCode: candidate,
    diff: { line: lineNumber, before: originalLine, after: fixedLine },
  };
}

function applyCategoryRuleFix(
  record: ErrorDirectoryRecord,
  code: string,
  lineNumber: number,
  parseCheck: ParseCheckFn
): DirectoryFixResult | null {
  const lines = code.split('\n');
  if (lineNumber < 1 || lineNumber > lines.length) return null;
  const line = lines[lineNumber - 1];

  // Explicit no-auto-close rule for ambiguous strings
  if (record.id === 'PY-QUOTES-001') {
    return null;
  }

  switch (record.id) {
    case 'PY-COLON-001': {
      const m = /^(\s*(?:if|elif|else|for|while|def|class)\b[^#\n]*?)(\s*(?:#.*)?)$/.exec(line);
      if (m && !m[1].trimEnd().endsWith(':')) {
        const fixed = `${m[1].replace(/\s+$/, '')}:${m[2]}`;
        return tryLineFix(code, lineNumber, fixed, parseCheck);
      }
      break;
    }

    case 'PY-KEYWORDS-001': {
      // Python 2 print "..." -> print("...")
      const m = /^(\s*)print\s+(?!\()(.+?)(\s*(?:#.*)?)$/.exec(line);
      if (m) {
        const fixed = `${m[1]}print(${m[2].trim()})${m[3]}`;
        return tryLineFix(code, lineNumber, fixed, parseCheck);
      }
      break;
    }

    case 'PY-KEYWORDS-003': {
      // else if -> elif
      const fixed = line.replace(/^(\s*)else\s+if\b/, '$1elif');
      return tryLineFix(code, lineNumber, fixed, parseCheck);
    }

    case 'PY-QUOTES-002': {
      const fixed = line
        .replace(/[\u201c\u201d]/g, '"')
        .replace(/[\u2018\u2019]/g, "'");
      return tryLineFix(code, lineNumber, fixed, parseCheck);
    }

    case 'PY-OTHER-002': {
      const fixed = line.replace(/;(\s*(?:#.*)?)$/, '$1');
      return tryLineFix(code, lineNumber, fixed, parseCheck);
    }

    case 'PY-OTHER-003': {
      const fixed = line.replace(/^(\s*)\/\//, '$1#');
      return tryLineFix(code, lineNumber, fixed, parseCheck);
    }

    case 'PY-OTHER-004': {
      // Prepend f to string literals with {ident}
      const fixed = line.replace(
        /(?<![fFrRbBuU])(["'])(?:(?!\1).)*\{[A-Za-z_][A-Za-z0-9_]*\}(?:(?!\1).)*\1/g,
        (m) => `f${m}`
      );
      return tryLineFix(code, lineNumber, fixed, parseCheck);
    }

    case 'PY-INDENTATION-002': {
      // Indent the following line by 4 spaces if it belongs under a block header
      if (lineNumber >= 1 && lineNumber <= lines.length) {
        const fixed = `    ${line.replace(/^\s+/, '')}`;
        return tryLineFix(code, lineNumber, fixed, parseCheck);
      }
      break;
    }

    default:
      break;
  }

  // Fallback for colon / brackets / spelling / keywords / quotes:
  // reuse generic repair on the failing line to find a valid parsing fix.
  if (
    record.category === 'colon' ||
    record.category === 'brackets' ||
    record.category === 'spelling' ||
    record.category === 'keywords' ||
    record.category === 'quotes'
  ) {
    const generic = attemptGenericRepair(code, lineNumber, parseCheck, true);
    if (generic) {
      return {
        correctedCode: generic.correctedCode,
        diff: generic.diff,
      };
    }
  }

  return null;
}

/**
 * Produces a corrected version of the code and a single-line diff for a matched
 * directory record without mutating the student's original code.
 */
export function buildDirectoryFix(
  record: ErrorDirectoryRecord,
  code: string,
  lineNumber: number,
  parseCheck: ParseCheckFn,
  tokenMatch?: TokenPatternMatch | null
): DirectoryFixResult {
  if (tokenMatch?.replacement !== undefined) {
    const candidate =
      code.slice(0, tokenMatch.start) + tokenMatch.replacement + code.slice(tokenMatch.end);
    const linesBefore = code.split('\n');
    const linesAfter = candidate.split('\n');
    const targetLine = tokenMatch.line;
    if (
      targetLine >= 1 &&
      targetLine <= linesBefore.length &&
      parseCheck(candidate).ok
    ) {
      return {
        correctedCode: candidate,
        diff: {
          line: targetLine,
          before: linesBefore[targetLine - 1],
          after: linesAfter[targetLine - 1],
        },
      };
    }
  }

  const categoryFix = applyCategoryRuleFix(record, code, lineNumber, parseCheck);
  if (categoryFix) {
    return categoryFix;
  }

  return { correctedCode: null, diff: null };
}
