import errorMappings from './errors.json';

interface ErrorMapping {
  type: string;
  pattern: string;
  message: string;
}

export interface FormattedPythonError {
  line: number | null;
  errorType: string | null;
  shortMessage: string;
  rawTraceback: string | null;
}

const MAPPINGS: ErrorMapping[] = errorMappings;

function applyPlaceholders(template: string, match: RegExpExecArray): string {
  return template.replace(/\{(\d+)\}/g, (_full, indexStr: string) => {
    const idx = Number(indexStr);
    return match[idx] ?? '';
  });
}

function findFriendlyMessage(errorType: string, rawMessage: string): string {
  for (const mapping of MAPPINGS) {
    if (mapping.type !== errorType) continue;
    const regex = new RegExp(mapping.pattern);
    const match = regex.exec(rawMessage);
    if (match) {
      return applyPlaceholders(mapping.message, match);
    }
  }
  return rawMessage || errorType;
}

/**
 * Parses a raw Python traceback or stderr message into a short friendly message,
 * the original Python error type name, an optional line number, and the raw traceback.
 */
export function formatPythonError(rawText: string): FormattedPythonError {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      line: null,
      errorType: null,
      shortMessage: rawText,
      rawTraceback: null,
    };
  }

  // Extract line number from either `File "...", line N` or `Line N:`
  let line: number | null = null;
  const tbLineMatches = [...trimmed.matchAll(/File\s+"[^"]*",\s+line\s+(\d+)/g)];
  if (tbLineMatches.length > 0) {
    line = Number(tbLineMatches[tbLineMatches.length - 1][1]);
  } else {
    const prefixMatch = /^Line\s+(\d+):/m.exec(trimmed);
    if (prefixMatch) {
      line = Number(prefixMatch[1]);
    }
  }

  // Extract the final `ErrorType: message` or bare `ErrorType` line (with optional `Line N: ` prefix)
  const lines = trimmed.split(/\r?\n/);
  const lastLine = lines[lines.length - 1].trim().replace(/^Line\s+\d+:\s*/, '');
  const errMatch = /^([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception|Interrupt))(?::\s*(.*))?$/.exec(lastLine);

  if (!errMatch) {
    return {
      line,
      errorType: null,
      shortMessage: trimmed,
      rawTraceback: lines.length > 1 ? trimmed : null,
    };
  }

  const errorType = errMatch[1];
  const rawMessage = (errMatch[2] ?? '').trim();
  const friendly = findFriendlyMessage(errorType, rawMessage);

  const shortMessage =
    errorType === 'KeyboardInterrupt'
      ? friendly
      : line !== null
        ? `Line ${line}: ${friendly}`
        : friendly;

  return {
    line,
    errorType,
    shortMessage,
    rawTraceback: lines.length > 1 || trimmed !== shortMessage ? trimmed : null,
  };
}
