import { tokenizePython } from './tokenizer';

export type MissStage = 'generic_repair' | 'final_message';

export interface MissLogEntry {
  errorType: string;
  tokenPattern: string;
  reachedStage: MissStage;
  timestamp: string;
}

const MISS_LOG_STORAGE_KEY = 'arche.forgiving.missLog.v1';
let memoryFallbackLog: MissLogEntry[] = [];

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
}): MissLogEntry {
  const entry: MissLogEntry = {
    errorType: input.errorType.trim() || 'SyntaxError',
    tokenPattern: anonymizeLineToTokenPattern(input.lineText),
    reachedStage: input.reachedStage,
    timestamp: new Date().toISOString(),
  };

  const current = readStoredLog();
  current.push(entry);
  writeStoredLog(current);
  return entry;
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
