import type { ErrorDirectoryRecord, LineDiff } from './types';
import { MESSAGES } from './messages';

/**
 * MVP flag: when false, repair messages show a one-line mechanical description
 * generated from the verified edit itself instead of hand-written directory text.
 * Set to true only when the corpus fix_type consistency gate reports 0 mismatches.
 */
export const SHOW_DIRECTORY_EXPLANATIONS = false;

export type EditFixType =
  | 'replace_word'
  | 'insert_token'
  | 'delete_token'
  | 'indent';

/**
 * Infers the mechanical edit type directly from a verified (before, after) line diff.
 */
export function inferEditFixType(diff: LineDiff): EditFixType {
  const before = diff.before;
  const after = diff.after;

  const beforeTrim = before.trimStart();
  const afterTrim = after.trimStart();
  if (beforeTrim === afterTrim && before.length !== after.length) {
    return 'indent';
  }

  if (after.length > before.length) {
    // Check if an identifier/word was replaced with a longer word (e.g. whil -> while)
    const beforeWords = before.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    const afterWords = after.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    if (
      beforeWords.length === afterWords.length &&
      beforeWords.some((w, i) => w !== afterWords[i]) &&
      before.replace(/[A-Za-z_][A-Za-z0-9_]*/g, '') ===
        after.replace(/[A-Za-z_][A-Za-z0-9_]*/g, '')
    ) {
      return 'replace_word';
    }
    return 'insert_token';
  }

  if (after.length < before.length) {
    const beforeWords = before.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    const afterWords = after.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    if (
      beforeWords.length === afterWords.length &&
      beforeWords.some((w, i) => w !== afterWords[i]) &&
      before.replace(/[A-Za-z_][A-Za-z0-9_]*/g, '') ===
        after.replace(/[A-Za-z_][A-Za-z0-9_]*/g, '')
    ) {
      return 'replace_word';
    }
    return 'delete_token';
  }

  return 'replace_word';
}

/**
 * Infers the expected fix_type for a directory record from its category/metadata.
 */
export function inferRecordFixType(
  record: ErrorDirectoryRecord
): EditFixType | null {
  if (record.category === 'indentation' || record.id.startsWith('PY-INDENTATION-')) {
    return 'indent';
  }
  if (record.category === 'spelling' || record.id.startsWith('PY-SPELLING-')) {
    return 'replace_word';
  }
  const text = `${record.title} ${record.interpretation}`.toLowerCase();
  if (/\b(extra|remove|delete|unmatched|doubled|trailing|unnecessary)\b/.test(text)) {
    return 'delete_token';
  }
  if (/\b(missing|insert|add|append|unclosed|unterminated|without brackets|wrap)\b/.test(text)) {
    return 'insert_token';
  }
  if (/\b(replace|rewrite|normalise|normalize|change|substitute|rename|casing|using|instead of)\b/.test(text)) {
    return 'replace_word';
  }
  if (record.category === 'colon' || record.category === 'brackets' || record.category === 'quotes') {
    return 'insert_token';
  }
  return 'replace_word';
}

export interface MistakeSpan {
  line: number;
  startCol: number;
  endCol: number;
}

/**
 * Computes a 0-based [startCol, endCol) span on the original line from a verified edit.
 * Never uses directory text or the oracle's "never closed" position for insertions.
 */
export function computeEditSpan(diff: LineDiff): MistakeSpan {
  const fixType = inferEditFixType(diff);
  const before = diff.before;
  const after = diff.after;

  if (fixType === 'indent') {
    const wsLen = before.length - before.trimStart().length;
    return {
      line: diff.line,
      startCol: 0,
      endCol: wsLen > 0 ? wsLen : Math.min(1, before.length),
    };
  }

  if (fixType === 'replace_word') {
    const beforeRe = /[A-Za-z_][A-Za-z0-9_]*/g;
    const afterWords = after.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    let match: RegExpExecArray | null;
    let idx = 0;
    while ((match = beforeRe.exec(before)) !== null) {
      if (afterWords[idx] !== undefined && match[0] !== afterWords[idx]) {
        return {
          line: diff.line,
          startCol: match.index,
          endCol: match.index + match[0].length,
        };
      }
      idx += 1;
    }
    return { line: diff.line, startCol: 0, endCol: Math.max(1, before.length) };
  }

  if (fixType === 'insert_token') {
    let i = 0;
    while (i < before.length && i < after.length && before[i] === after[i]) i++;
    const startCol = i > 0 ? i - 1 : 0;
    const endCol = Math.max(startCol + 1, Math.min(before.length, i));
    return { line: diff.line, startCol, endCol };
  }

  // delete_token
  let i = 0;
  while (i < before.length && i < after.length && before[i] === after[i]) i++;
  const delLen = Math.max(1, before.length - after.length);
  return {
    line: diff.line,
    startCol: i,
    endCol: Math.min(before.length, i + delLen),
  };
}

export interface MechanicalDialogRow {
  heading: string;
  line: number;
  typed: string;
  understood: string;
  explanation: string;
}

/**
 * Generates the mechanical dialog heading and TYPED | UNDERSTOOD | EXPLANATION
 * row strictly from a verified edit (never directory text).
 */
export function buildMechanicalDialogRow(diff: LineDiff): MechanicalDialogRow {
  const fixType = inferEditFixType(diff);
  const before = diff.before;
  const after = diff.after;
  const line = diff.line;

  if (fixType === 'indent') {
    return {
      heading: MESSAGES.dialog.indentHeading(),
      line,
      typed: before.trimStart(),
      understood: after,
      explanation: MESSAGES.dialog.indentExplanation(line),
    };
  }

  if (fixType === 'replace_word') {
    const beforeWords = before.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    const afterWords = after.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    for (let i = 0; i < Math.min(beforeWords.length, afterWords.length); i++) {
      if (beforeWords[i] !== afterWords[i]) {
        const x = beforeWords[i];
        const y = afterWords[i];
        const isCall = new RegExp(`\\b${x}\\s*\\(`).test(before);
        return {
          heading: MESSAGES.dialog.replaceWordHeading(x, y),
          line,
          typed: isCall ? `${x}()` : x,
          understood: isCall ? `${y}()` : y,
          explanation: isCall
            ? MESSAGES.dialog.replaceWordCallExplanation(x, y)
            : MESSAGES.dialog.replaceWordExplanation(x, y),
        };
      }
    }
    return {
      heading: `You typed ${before.trim()}. We read it as ${after.trim()}.`,
      line,
      typed: before.trim(),
      understood: after.trim(),
      explanation: `Interpreted ${before.trim()} as ${after.trim()}.`,
    };
  }

  if (fixType === 'insert_token') {
    let i = 0;
    while (i < before.length && i < after.length && before[i] === after[i]) i++;
    const tok = after.slice(i, i + (after.length - before.length)).trim() || ':';
    return {
      heading: MESSAGES.dialog.insertTokenHeading(tok),
      line,
      typed: before.trim(),
      understood: after.trim(),
      explanation: MESSAGES.dialog.insertTokenExplanation(tok, line),
    };
  }

  // delete_token
  let i = 0;
  while (i < before.length && i < after.length && before[i] === after[i]) i++;
  const rawTok = before.slice(i, i + (before.length - after.length));
  const isInvisible = /[\u0000-\u001f\u007f\u200b-\u200f\ufeff]/.test(rawTok);
  const tok = isInvisible ? 'invisible character' : rawTok.trim() || ')';
  return {
    heading: isInvisible
      ? MESSAGES.dialog.deleteInvisibleHeading()
      : MESSAGES.dialog.deleteTokenHeading(tok),
    line,
    typed: before.trim(),
    understood: after.trim() || '(removed)',
    explanation: isInvisible
      ? MESSAGES.dialog.deleteInvisibleExplanation(line)
      : MESSAGES.dialog.deleteTokenExplanation(tok, line),
  };
}
export function describeEditMechanically(diff: LineDiff): string {
  const fixType = inferEditFixType(diff);
  const before = diff.before;
  const after = diff.after;

  if (fixType === 'indent') {
    return 'Indented this line';
  }

  if (fixType === 'replace_word') {
    const beforeWords = before.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    const afterWords = after.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    for (let i = 0; i < Math.min(beforeWords.length, afterWords.length); i++) {
      if (beforeWords[i] !== afterWords[i]) {
        return `Changed \`${beforeWords[i]}\` to \`${afterWords[i]}\``;
      }
    }
    return `Changed \`${before.trim()}\` to \`${after.trim()}\``;
  }

  if (fixType === 'insert_token') {
    let i = 0;
    while (i < before.length && i < after.length && before[i] === after[i]) i++;
    const inserted = after.slice(i, i + (after.length - before.length));
    const tok = inserted.trim() || inserted;
    return tok ? `Added a missing \`${tok}\`` : 'Added a missing token';
  }

  // delete_token
  let i = 0;
  while (i < before.length && i < after.length && before[i] === after[i]) i++;
  const deleted = before.slice(i, i + (before.length - after.length));
  const isInvisible = /[\u0000-\u001f\u007f\u200b-\u200f\ufeff]/.test(deleted);
  const tok = isInvisible ? 'invisible character' : deleted.trim() || deleted;
  return tok ? `Removed an extra \`${tok}\`` : 'Removed an extra token';
}
