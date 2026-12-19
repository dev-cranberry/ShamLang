import { loadPyodide, type PyodideInterface } from 'pyodide';
import type { ParseCheckResult } from '../src/forgiving/index.ts';

let pyInstance: PyodideInterface | null = null;
let pyVersionString = '';
const parseCache = new Map<string, ParseCheckResult>();

export async function initPyodideOracle(): Promise<string> {
  if (pyInstance) return pyVersionString;
  pyInstance = await loadPyodide();
  pyVersionString = String(pyInstance.runPython('import sys; sys.version')).trim();
  pyInstance.runPython(`
import ast, io, json, sys

def __arche_parse__(src):
    try:
        ast.parse(src, filename="<user>", mode="exec")
        return '{"ok":true}'
    except SyntaxError as e:
        return json.dumps({
            "ok": False,
            "line": e.lineno,
            "col": e.offset,
            "errorType": type(e).__name__,
            "message": e.msg or "invalid syntax",
            "rawTraceback": f'File "<user>", line {e.lineno}\\n{type(e).__name__}: {e.msg}'
        })

def __arche_run__(src):
    out = io.StringIO()
    err = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out, err
    ns = {"__name__": "__main__", "input": lambda prompt="": "hello"}
    steps = [0]
    def _trace(frame, event, arg):
        steps[0] += 1
        if steps[0] > 20000:
            raise TimeoutError("Execution step limit exceeded")
        return _trace
    try:
        sys.settrace(_trace)
        exec(compile(src, "<user>", "exec"), ns, ns)
        return json.dumps({"ok": True, "stdout": out.getvalue(), "stderr": err.getvalue(), "error": None})
    except BaseException as e:
        tb = e.__traceback__
        lineno = None
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == "<user>":
                lineno = tb.tb_lineno
            tb = tb.tb_next
        return json.dumps({
            "ok": False,
            "stdout": out.getvalue(),
            "stderr": f"{type(e).__name__}: {e}",
            "error": {
                "line": lineno,
                "errorType": type(e).__name__,
                "message": str(e),
                "rawTraceback": f'File "<user>", line {lineno}\\n{type(e).__name__}: {e}'
            }
        })
    finally:
        sys.settrace(None)
        sys.stdout, sys.stderr = old_out, old_err
`);
  return pyVersionString;
}

export function getPyodideVersion(): string {
  return pyVersionString;
}

/**
 * Primary Python 3.14.2 oracle (same Pyodide 314.0.8 build as the IDE runner worker).
 */
export function pyodideParseCheck(code: string): ParseCheckResult {
  const cached = parseCache.get(code);
  if (cached) return cached;
  if (!pyInstance) {
    throw new Error('Pyodide oracle not initialized. Call await initPyodideOracle() first.');
  }

  const globals = pyInstance.globals;
  globals.set('__arche_src_tmp__', code);
  const raw = String(pyInstance.runPython('__arche_parse__(__arche_src_tmp__)'));
  globals.delete('__arche_src_tmp__');

  const parsed = JSON.parse(raw) as
    | { ok: true }
    | { ok: false; line: number | null; col?: number | null; errorType: string; message: string; rawTraceback: string };

  const result: ParseCheckResult = parsed.ok
    ? { ok: true }
    : {
        ok: false,
        error: {
          line: parsed.line,
          col: parsed.col ?? null,
          errorType: parsed.errorType,
          message: parsed.message,
          rawTraceback: parsed.rawTraceback,
        },
      };

  parseCache.set(code, result);
  return result;
}

export function pyodideRunDeterministic(code: string): {
  ok: boolean;
  stdout: string;
  stderr: string;
  error: { line: number | null; errorType: string; message: string; rawTraceback: string } | null;
} {
  if (!pyInstance) {
    throw new Error('Pyodide oracle not initialized. Call await initPyodideOracle() first.');
  }
  const globals = pyInstance.globals;
  globals.set('__arche_src_tmp__', code);
  const raw = String(pyInstance.runPython('__arche_run__(__arche_src_tmp__)'));
  globals.delete('__arche_src_tmp__');
  return JSON.parse(raw) as {
    ok: boolean;
    stdout: string;
    stderr: string;
    error: { line: number | null; errorType: string; message: string; rawTraceback: string } | null;
  };
}
