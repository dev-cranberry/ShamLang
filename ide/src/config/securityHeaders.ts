import fs from 'node:fs';
import path from 'node:path';

/**
 * Single source of truth for COOP/COEP headers required by SharedArrayBuffer + Atomics.wait.
 * Reads from public/_headers so Vite dev/preview and static deploy share one config.
 */
function loadDeployHeaders(): Record<string, string> {
  const headersPath = path.resolve(process.cwd(), 'public/_headers');
  const raw = fs.readFileSync(headersPath, 'utf8');
  const result: Record<string, string> = {};

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    const value = trimmed.slice(colonIdx + 1).trim();
    if (key && value) {
      result[key] = value;
    }
  }

  return result;
}

export const CROSS_ORIGIN_ISOLATION_HEADERS: Record<string, string> = loadDeployHeaders();
