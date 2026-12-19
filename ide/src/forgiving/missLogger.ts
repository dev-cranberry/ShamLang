import { tokenizePython } from './tokenizer';

export type MissStage = 'generic_repair' | 'final_message';

export interface MissLogEntry {
  signature: string;
  family: string;
  sanitisedSnippet: string;
  outcome: 'blocked' | 'repaired_generic';
  errorType: string;
  tokenPattern: string;
  reachedStage: MissStage;
  timestamp: string;
}

const MISS_LOG_STORAGE_KEY = 'arche.forgiving.missLog.v1';
let memoryFallbackLog: MissLogEntry[] = [];

/**
 * Strips comments and replaces identifiers (v1, v2, ...), numbers (0), and
 * string literal contents ("<STR>") with safe placeholders so no student
 * names, emails, phone numbers, or free text remain.
 */
export function sanitiseSnippet(code: string): string {
  const idMap = new Map<string, string>();
  let nextId = 1;
  const getVar = (name: string): string => {
    let mapped = idMap.get(name);
    if (!mapped) {
      mapped = `v${nextId++}`;
      idMap.set(name, mapped);
    }
    return mapped;
  };

  const lines = code.split(/\r?\n/);
  const outLines: string[] = [];

  for (const line of lines) {
    // Strip comment outside string literals, replacing comment text with placeholder
    let codePart = line;
    let hasComment = false;
    let inQuote: '"' | "'" | null = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuote) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === inQuote) inQuote = null;
      } else {
        if (ch === '"' || ch === "'") {
          inQuote = ch;
        } else if (ch === '#') {
          codePart = line.slice(0, i);
          hasComment = true;
          break;
        }
      }
    }

    const tokens = tokenizePython(codePart);
    const parts: string[] = [];
    for (const tok of tokens) {
      if (tok.kind === 'NEWLINE') continue;
      if (tok.kind === 'KEYWORD') {
        parts.push(tok.value);
      } else if (tok.kind === 'NAME') {
        parts.push(getVar(tok.value));
      } else if (tok.kind === 'NUMBER') {
        parts.push('0');
      } else if (tok.kind === 'STRING') {
        parts.push('"<STR>"');
      } else {
        parts.push(tok.value);
      }
    }

    const rebuilt = parts.join(' ');
    outLines.push(hasComment ? (rebuilt ? `${rebuilt} # <COMMENT>` : '# <COMMENT>') : rebuilt);
  }

  return outLines.join('\n');
}

export function inferMissFamily(errorType: string, tokenPattern: string): string {
  const et = errorType.toLowerCase();
  if (et.includes('indent')) return 'indentation';
  if (et.includes('name')) return 'naming';
  if (et.includes('type')) return 'types';
  if (tokenPattern.includes("OP('(')") || tokenPattern.includes("OP('[')")) return 'brackets';
  if (tokenPattern.includes('STRING')) return 'quotes';
  if (tokenPattern.includes("OP(':')")) return 'colon';
  return 'other';
}

/**
 * Converts a Python line into an anonymized token pattern with variable names,
 * numbers, and string literal contents stripped.
 */
export function anonymizeLineToTokenPattern(lineText: string): string {
  const tokens = tokenizePython(lineText);
  const parts: string[] = [];

  for (const tok of tokens) {
    if (tok.kind === 'NEWLINE') continue;
    if (tok.kind === 'KEYWORD') {
      parts.push(tok.value.toUpperCase());
    } else if (tok.kind === 'NAME') {
      parts.push('NAME');
    } else if (tok.kind === 'NUMBER') {
      parts.push('NUMBER');
    } else if (tok.kind === 'STRING') {
      parts.push('STRING');
    } else {
      parts.push(`OP('${tok.value}')`);
    }
  }

  return parts.join(' ');
}

function readStoredLog(): MissLogEntry[] {
  try {
    if (typeof localStorage === 'undefined') {
      return [...memoryFallbackLog];
    }
    const raw = localStorage.getItem(MISS_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MissLogEntry[]) : [];
  } catch {
    return [...memoryFallbackLog];
  }
}

function writeStoredLog(entries: MissLogEntry[]): void {
  memoryFallbackLog = [...entries];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MISS_LOG_STORAGE_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignore storage quota or restricted context errors.
  }
}

/**
 * Logs an anonymized miss entry when an error reaches generic repair or the
 * final unresolved message.
 */
export function logMiss(input: {
  errorType: string;
  lineText: string;
  reachedStage: MissStage;
  family?: string;
}): MissLogEntry {
  const errorType = input.errorType.trim() || 'SyntaxError';
  const tokenPattern = anonymizeLineToTokenPattern(input.lineText);
  const signature = `${errorType}::${tokenPattern}`;
  const family = input.family ?? inferMissFamily(errorType, tokenPattern);
  const sanitisedSnippet = sanitiseSnippet(input.lineText);
  const outcome: 'blocked' | 'repaired_generic' =
    input.reachedStage === 'generic_repair' ? 'repaired_generic' : 'blocked';

  const entry: MissLogEntry = {
    signature,
    family,
    sanitisedSnippet,
    outcome,
    errorType,
    tokenPattern,
    reachedStage: input.reachedStage,
    timestamp: new Date().toISOString(),
  };

  const current = readStoredLog();
  current.push(entry);
  writeStoredLog(current);

  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    fetch('/__arche/miss-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(current),
    }).catch(() => {
      // Ignore network errors when not running under Vite dev server.
    });
  }

  return entry;
}

export function reportToMarkdownLog(input: {
  signature: string;
  family: string;
  lineText: string;
  reason: string;
}): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  const payload = {
    signature: input.signature,
    family: input.family,
    sanitisedSnippet: sanitiseSnippet(input.lineText),
    reason: input.reason,
    timestamp: new Date().toISOString(),
  };
  fetch('/__arche/error-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {
    // Ignore network errors when not running under Vite dev server.
  });
}

export function getMissLog(): MissLogEntry[] {
  return readStoredLog();
}

export function clearMissLog(): void {
  writeStoredLog([]);
}

export function exportMissLogJson(): string {
  return JSON.stringify(readStoredLog(), null, 2);
}

export function downloadMissLogJson(filename = 'forgiving-miss-log.json'): void {
  const json = exportMissLogJson();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
