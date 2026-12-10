import { spawnSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import type { ParseCheckResult } from '../src/forgiving/index.ts';

const parseCache = new Map<string, ParseCheckResult>();

const PERSISTENT_PY_SERVER = `
import ast, json, sys
for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    src = json.loads(line)
    try:
        ast.parse(src, filename="<user>", mode="exec")
        sys.stdout.write('{"ok":true}\\n')
    except SyntaxError as e:
        sys.stdout.write(json.dumps({
            "ok": False,
            "line": e.lineno,
            "errorType": type(e).__name__,
            "message": e.msg or "invalid syntax",
            "rawTraceback": f'File "<user>", line {e.lineno}\\n{type(e).__name__}: {e.msg}'
        }) + '\\n')
    sys.stdout.flush()
`;

const WORKER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');
const { spawn } = require('node:child_process');
const ctrl = new Int32Array(workerData.ctrlSab);
const dataBuf = Buffer.from(workerData.dataSab);

const py = spawn('python', ['-S', '-u', '-c', workerData.pyScript], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

let pendingBuf = '';
py.stdout.on('data', (chunk) => {
  pendingBuf += chunk.toString('utf8');
  const nl = pendingBuf.indexOf('\\n');
  if (nl !== -1) {
    const line = pendingBuf.slice(0, nl);
    pendingBuf = pendingBuf.slice(nl + 1);
    const bytes = Buffer.from(line, 'utf8');
    bytes.copy(dataBuf, 0);
    Atomics.store(ctrl, 1, bytes.length);
    Atomics.store(ctrl, 0, 2);
    Atomics.notify(ctrl, 0, 1);
  }
});

parentPort.on('message', (msg) => {
  if (msg.type === 'PARSE') {
    py.stdin.write(JSON.stringify(msg.code) + '\\n');
  } else if (msg.type === 'CLOSE') {
    py.kill();
    process.exit(0);
  }
});
`;

const ctrlSab = new SharedArrayBuffer(8);
const dataSab = new SharedArrayBuffer(1024 * 1024);
const ctrl = new Int32Array(ctrlSab);
const dataBuf = Buffer.from(dataSab);

const worker = new Worker(WORKER_SOURCE, {
  eval: true,
  workerData: { ctrlSab, dataSab, pyScript: PERSISTENT_PY_SERVER },
});
worker.unref();

/**
 * Real CPython 3.12 ast.parse() oracle for Node test scripts.
 * Uses a persistent CPython subprocess; never uses Lezer or any editor grammar.
 */
export function cpythonParseCheck(code: string): ParseCheckResult {
  const cached = parseCache.get(code);
  if (cached) return cached;

  Atomics.store(ctrl, 0, 1);
  worker.postMessage({ type: 'PARSE', code });
  while (Atomics.load(ctrl, 0) === 1) {
    Atomics.wait(ctrl, 0, 1);
  }

  const len = Atomics.load(ctrl, 1);
  const raw = dataBuf.subarray(0, len).toString('utf8');
  const parsed = JSON.parse(raw) as
    | { ok: true }
    | { ok: false; line: number | null; errorType: string; message: string; rawTraceback: string };

  const result: ParseCheckResult = parsed.ok
    ? { ok: true }
    : {
        ok: false,
        error: {
          line: parsed.line,
          errorType: parsed.errorType,
          message: parsed.message,
          rawTraceback: parsed.rawTraceback,
        },
      };

  parseCache.set(code, result);
  return result;
}

const EXEC_SCRIPT = `
import builtins, io, json, sys
src = sys.stdin.read()
out = io.StringIO()
old_stdout = sys.stdout
sys.stdout = out
builtins.input = lambda prompt="": "5"
try:
    exec(compile(src, "<user>", "exec"), {"__name__": "__main__"})
    print(json.dumps({"ok": True, "stdout": out.getvalue()}), file=old_stdout)
except Exception as e:
    print(json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}"}), file=old_stdout)
finally:
    sys.stdout = old_stdout
`;

/**
 * Executes a Python program in CPython 3.12 with mocked input() and returns stdout.
 */
export function cpythonRunDeterministic(
  code: string
): { ok: true; stdout: string } | { ok: false; error: string } {
  const res = spawnSync('python', ['-c', EXEC_SCRIPT], {
    input: code,
    encoding: 'utf8',
    timeout: 5000,
  });
  if (res.error) {
    return { ok: false, error: res.error.message };
  }
  try {
    return JSON.parse((res.stdout || '').trim()) as
      | { ok: true; stdout: string }
      | { ok: false; error: string };
  } catch {
    return { ok: false, error: res.stderr || 'CPython exec failed' };
  }
}
