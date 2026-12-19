/// <reference lib="webworker" />
import type {
  GraphicsCommand,
  RunnerWorkerRequest,
  RunnerWorkerResponse,
  StepSnapshot,
} from './protocol';
import { ForgivingEngine } from '../forgiving/engine';
import type { ParseCheckResult, PythonParseError, StrictnessLevel } from '../forgiving/types';
import { TURTLE_PYTHON_SOURCE } from './turtleModule';

const PYODIDE_VERSION = '314.0.8';
const PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const PYODIDE_MODULE_URL = `${PYODIDE_INDEX_URL}pyodide.mjs`;

const INPUT_STATE_WAIT = 0;
const INPUT_STATE_READY = 1;
const INPUT_STATE_CANCELLED = 2;

const DEBUG_WAIT = 0;
const DEBUG_CONTINUE = 2;

interface PyodideDict {
  set(key: string, value: unknown): void;
  destroy(): void;
}

interface PyodideInterface {
  globals: {
    get(name: string): () => PyodideDict;
  };
  registerJsModule(name: string, module: Record<string, unknown>): void;
  setInterruptBuffer(buf: Uint8Array): void;
  setStdout(opts: { write: (buf: Uint8Array) => number; isatty?: boolean }): void;
  setStderr(opts: { write: (buf: Uint8Array) => number; isatty?: boolean }): void;
  runPython(code: string, options?: { globals?: PyodideDict }): unknown;
}

let pyodide: PyodideInterface | null = null;
let bindRunInput: ((jsFn: (prompt: string) => string | null, ns: PyodideDict) => void) | null = null;
let resetTurtleRuntime: (() => void) | null = null;
let flushTurtleRuntime: (() => void) | null = null;
let sharedInputBuffer: SharedArrayBuffer | null = null;
let inputCtrl: Int32Array | null = null;
let debugCtrl: Int32Array | null = null;
let interruptView: Uint8Array | null = null;
let activeRunId = 0;
let runStepCode: ((code: string, ns: PyodideDict) => void) | null = null;
let forgivingEngine: ForgivingEngine | null = null;

function getForgivingEngine(): ForgivingEngine {
  if (!forgivingEngine) {
    forgivingEngine = new ForgivingEngine();
  }
  return forgivingEngine;
}

function parsePythonErrorFromTraceback(rawMessage: string): PythonParseError {
  const lines = rawMessage
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  const lastLine = lines[lines.length - 1] ?? 'SyntaxError: invalid syntax';
  const colonIdx = lastLine.indexOf(':');
  const errorType = colonIdx !== -1 ? lastLine.slice(0, colonIdx).trim() : 'SyntaxError';
  const message = colonIdx !== -1 ? lastLine.slice(colonIdx + 1).trim() : lastLine;

  let line: number | null = null;
  let col: number | null = null;
  const lineRegex = /File "<(?:exec|user)>", line (\d+)/g;
  let match: RegExpExecArray | null;
  while ((match = lineRegex.exec(rawMessage)) !== null) {
    line = Number(match[1]);
  }
  const caretLine = lines.find((l) => /^\s*\^+\s*$/.test(l) || /^\s*[~^]+\s*$/.test(l));
  if (caretLine) {
    const caretIdx = caretLine.search(/[~^]/);
    if (caretIdx >= 4) {
      col = caretIdx - 4 + 1;
    }
  }

  return { line, col, errorType, message, rawTraceback: rawMessage };
}

function parsePythonWithPyodide(source: string): ParseCheckResult {
  if (!pyodide) {
    return {
      ok: false,
      error: { line: 1, errorType: 'RuntimeError', message: 'Python runtime not ready', rawTraceback: '' },
    };
  }
  const dictCtor = pyodide.globals.get('dict');
  const ns = dictCtor();
  try {
    ns.set('__arche_src__', source);
    pyodide.runPython("compile(__arche_src__, '<user>', 'exec')", { globals: ns });
    return { ok: true };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    return { ok: false, error: parsePythonErrorFromTraceback(raw) };
  } finally {
    try {
      ns.destroy();
    } catch {
      // Ignore cleanup errors.
    }
    try {
      (dictCtor as unknown as { destroy?: () => void }).destroy?.();
    } catch {
      // Ignore cleanup errors.
    }
  }
}

function post(msg: RunnerWorkerResponse): void {
  self.postMessage(msg);
}

function formatTrimmedPythonError(rawMessage: string): string {
  const lines = rawMessage
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  const lastLine = lines[lines.length - 1] ?? 'PythonError';

  let lineNumber: string | null = null;
  const lineRegex = /File "<(?:exec|user)>", line (\d+)/g;
  let match: RegExpExecArray | null;
  while ((match = lineRegex.exec(rawMessage)) !== null) {
    lineNumber = match[1];
  }

  return lineNumber ? `Line ${lineNumber}: ${lastLine}\n` : `${lastLine}\n`;
}

/**
 * Blocks the worker on SharedArrayBuffer while paused in step mode.
 * Returns [action, targetLine].
 */
function jsDebugWait(snapshotJson: string): [number, number] {
  if (!debugCtrl) {
    return [DEBUG_CONTINUE, 0];
  }

  try {
    flushTurtleRuntime?.();
  } catch {
    // Ignore flush errors.
  }

  Atomics.store(debugCtrl, 0, DEBUG_WAIT);
  const snapshot = JSON.parse(snapshotJson) as StepSnapshot;
  post({
    type: 'STEP_PAUSED',
    runId: activeRunId,
    snapshot,
  });

  while (true) {
    const action = Atomics.load(debugCtrl, 0);
    if (action !== DEBUG_WAIT) {
      const targetLine = Atomics.load(debugCtrl, 1);
      return [action, targetLine];
    }
    Atomics.wait(debugCtrl, 0, DEBUG_WAIT);
  }
}

function isKeyboardInterruptError(err: unknown): boolean {
  if (interruptView && interruptView[0] === 2) {
    return true;
  }
  if (err && typeof err === 'object') {
    const maybe = err as { type?: string; message?: string };
    if (maybe.type === 'KeyboardInterrupt') return true;
    if (typeof maybe.message === 'string' && /KeyboardInterrupt\s*$/.test(maybe.message.trim())) {
      return true;
    }
  }
  return false;
}

/**
 * Synchronous stdin bridge called from Python's input(prompt).
 * Posts INPUT_REQUEST to the main thread and blocks with Atomics.wait until
 * provideInput(text) writes UTF-8 bytes or stop() sets INPUT_STATE_CANCELLED.
 */
function jsArcheInput(promptText: string): string | null {
  if (!sharedInputBuffer || !inputCtrl) {
    return '';
  }

  // Flush any pending turtle drawing commands before blocking on input().
  try {
    flushTurtleRuntime?.();
  } catch {
    // Ignore flush errors.
  }

  Atomics.store(inputCtrl, 0, INPUT_STATE_WAIT);
  post({
    type: 'INPUT_REQUEST',
    runId: activeRunId,
    promptText,
  });

  while (true) {
    const state = Atomics.load(inputCtrl, 0);
    if (state === INPUT_STATE_CANCELLED) {
      return null;
    }
    if (state === INPUT_STATE_READY) {
      const byteLength = Atomics.load(inputCtrl, 1);
      // Copy out of SharedArrayBuffer before decoding (TextDecoder rejects shared views).
      const copy = new Uint8Array(sharedInputBuffer, 8, byteLength).slice();
      return new TextDecoder().decode(copy);
    }
    Atomics.wait(inputCtrl, 0, INPUT_STATE_WAIT);
  }
}

async function initPyodide(languageId: string): Promise<void> {
  post({ type: 'LOADING' });

  try {
    const mod = (await import(/* @vite-ignore */ PYODIDE_MODULE_URL)) as {
      loadPyodide: (opts: { indexURL: string }) => Promise<PyodideInterface>;
    };

    const instance = await mod.loadPyodide({
      indexURL: PYODIDE_INDEX_URL,
    });

    if (interruptView) {
      instance.setInterruptBuffer(interruptView);
    }

    // Register lightweight JS graphics bridge and inject Python turtle module into sys.modules.
    instance.registerJsModule('_arche_graphics_bridge', {
      emit(commandsJson: string) {
        try {
          const commands = JSON.parse(commandsJson) as GraphicsCommand[];
          if (Array.isArray(commands) && commands.length > 0) {
            post({ type: 'GRAPHICS', runId: activeRunId, commands });
          }
        } catch {
          // Ignore malformed batch.
        }
      },
    });

    instance.runPython(`
import sys, types
_arche_turtle_mod = types.ModuleType("turtle")
exec(${JSON.stringify(TURTLE_PYTHON_SOURCE)}, _arche_turtle_mod.__dict__)
sys.modules["turtle"] = _arche_turtle_mod
`);
    resetTurtleRuntime = instance.runPython(
      'import sys; sys.modules["turtle"]._reset_runtime',
    ) as () => void;
    flushTurtleRuntime = instance.runPython(
      'import sys; sys.modules["turtle"]._flush',
    ) as () => void;

    // Install synchronous input bridge factory once and keep reference for clean-namespace binding.
    bindRunInput = instance.runPython(`
import builtins as _arche_builtins

def _arche_bind_input(js_fn, ns):
    def _arche_input(prompt=""):
        result = js_fn("" if prompt is None else str(prompt))
        if result is None:
            raise KeyboardInterrupt()
        return result
    ns["input"] = _arche_input
    _arche_builtins.input = _arche_input

_arche_bind_input
`) as (jsFn: (prompt: string) => string | null, ns: PyodideDict) => void;

    // Install step-mode tracer helper once; normal Run never invokes it.
    instance.registerJsModule('_arche_debug_bridge', {
      waitForAction: jsDebugWait,
    });

    runStepCode = instance.runPython(`
import inspect
import json
import sys
import types
import _arche_debug_bridge

def _arche_truncate(text, limit=80):
    if len(text) <= limit:
        return text
    return text[:limit - 1] + "…"

def _arche_format_value(val):
    if inspect.isfunction(val) and getattr(val, "__module__", None) == "__main__":
        return f"<function {val.__name__}>", "function"
    if isinstance(val, list):
        items = [_arche_truncate(repr(x), 40) for x in val[:10]]
        suffix = f", … {len(val) - 10} more" if len(val) > 10 else ""
        return _arche_truncate("[" + ", ".join(items) + suffix + "]"), "list"
    if isinstance(val, tuple):
        items = [_arche_truncate(repr(x), 40) for x in val[:10]]
        suffix = f", … {len(val) - 10} more" if len(val) > 10 else ""
        comma = "," if len(val) == 1 else ""
        return _arche_truncate("(" + ", ".join(items) + comma + suffix + ")"), "tuple"
    if isinstance(val, set):
        seq = list(val)
        items = [_arche_truncate(repr(x), 40) for x in seq[:10]]
        suffix = f", … {len(seq) - 10} more" if len(seq) > 10 else ""
        return _arche_truncate("{" + ", ".join(items) + suffix + "}") if seq else "set()", "set"
    if isinstance(val, dict):
        pairs = list(val.items())
        items = [f"{_arche_truncate(repr(k), 25)}: {_arche_truncate(repr(v), 30)}" for k, v in pairs[:10]]
        suffix = f", … {len(pairs) - 10} more" if len(pairs) > 10 else ""
        return _arche_truncate("{" + ", ".join(items) + suffix + "}"), "dict"
    return _arche_truncate(repr(val)), type(val).__name__

def _arche_should_hide(name, val):
    if name.startswith("_") or "_arche" in name:
        return True
    if isinstance(val, types.ModuleType):
        return True
    if inspect.isbuiltin(val) or inspect.ismethoddescriptor(val):
        return True
    if inspect.isfunction(val) or inspect.isclass(val):
        mod = getattr(val, "__module__", None)
        fn_name = getattr(val, "__name__", "")
        if mod != "__main__" or "_arche" in fn_name:
            return True
    val_mod = getattr(type(val), "__module__", None)
    if val_mod not in (None, "builtins", "__main__"):
        return True
    if "_arche" in repr(val):
        return True
    return False

def _arche_run_step(code_str, ns):
    compiled = compile(code_str, "<user>", "exec")
    prev_frames = {}
    is_first = True
    target_line = 0

    def _trace(frame, event, arg):
        nonlocal prev_frames, is_first, target_line
        if frame.f_code.co_filename != "<user>":
            return None
        if event != "line":
            return _trace

        lineno = frame.f_lineno
        if target_line > 0 and lineno != target_line:
            return _trace
        target_line = 0

        frames = []
        f = frame
        while f is not None:
            if f.f_code.co_filename == "<user>":
                frames.append(f)
            f = f.f_back

        call_stack = []
        new_prev_frames = {}
        for idx, fr in enumerate(frames):
            fname = "Global" if fr.f_code.co_name == "<module>" else fr.f_code.co_name
            frame_key = (idx, fname)
            prev_vars = prev_frames.get(frame_key, {})
            curr_vars = {}
            out_vars = []

            for k, v in fr.f_locals.items():
                if _arche_should_hide(k, v):
                    continue
                val_str, type_str = _arche_format_value(v)
                curr_vars[k] = (val_str, type_str)
                changed = (k not in prev_vars) or (prev_vars[k] != (val_str, type_str))
                if is_first or changed:
                    out_vars.append({
                        "name": k,
                        "value": val_str,
                        "type": type_str,
                        "changed": (not is_first) and changed,
                    })

            new_prev_frames[frame_key] = curr_vars
            call_stack.append({
                "functionName": fname,
                "variables": out_vars,
            })

        prev_frames = new_prev_frames
        payload = {
            "line": lineno,
            "callStack": call_stack,
            "isDelta": not is_first,
        }
        is_first = False

        res = _arche_debug_bridge.waitForAction(json.dumps(payload))
        action = int(res[0])
        t_line = int(res[1])

        if action == 3:
            raise KeyboardInterrupt()
        if action == 2:
            sys.settrace(None)
            return None
        if action == 4 and t_line > 0:
            target_line = t_line
        return _trace

    sys.settrace(_trace)
    try:
        exec(compiled, ns, ns)
    finally:
        sys.settrace(None)

_arche_run_step
`) as (code: string, ns: PyodideDict) => void;

    pyodide = instance;
    try {
      const pyVer = instance.runPython('import sys; sys.version');
      console.info(`[Pyodide ${PYODIDE_VERSION}] sys.version:`, pyVer);
    } catch {
      // Read-only version log; non-fatal.
    }
    post({ type: 'READY', languageId });
  } catch (err) {
    post({
      type: 'LOAD_ERROR',
      message: err instanceof Error ? err.message : 'Failed to load Python runtime',
    });
  }
}

function executePython(
  runId: number,
  code: string,
  stepMode = false,
  strictnessLevel: StrictnessLevel = 'standard'
): void {
  if (!pyodide) {
    post({
      type: 'ERROR',
      runId,
      message: 'Python runtime is not ready yet.\n',
    });
    return;
  }

  activeRunId = runId;
  if (interruptView) {
    interruptView[0] = 0;
  }

  let codeToExecute = code;
  const evaluation = getForgivingEngine().evaluateProgram(
    code,
    parsePythonWithPyodide,
    strictnessLevel
  );
  for (const outcome of evaluation.outcomes) {
    post({ type: 'FORGIVING_OUTCOME', runId, outcome });
  }
  post({
    type: 'FORGIVING_EVALUATION',
    runId,
    shouldRun: evaluation.shouldRun,
    attemptScore: evaluation.attemptScore,
    deductions: evaluation.deductions,
    budgetExhausted: evaluation.budgetExhausted,
  });
  if (!evaluation.shouldRun || !evaluation.finalCode) {
    if (evaluation.summaryMessage) {
      post({
        type: 'OUTPUT',
        runId,
        text: `${evaluation.summaryMessage}\n`,
        stream: 'stderr',
      });
    }
    post({ type: 'COMPLETED', runId });
    return;
  }
  codeToExecute = evaluation.finalCode;

  const stdoutDecoder = new TextDecoder();
  const stderrDecoder = new TextDecoder();

  pyodide.setStdout({
    isatty: false,
    write(buf: Uint8Array): number {
      const text = stdoutDecoder.decode(buf, { stream: true });
      if (text.length > 0) {
        post({ type: 'OUTPUT', runId, text, stream: 'stdout' });
      }
      return buf.length;
    },
  });

  pyodide.setStderr({
    isatty: false,
    write(buf: Uint8Array): number {
      const text = stderrDecoder.decode(buf, { stream: true });
      if (text.length > 0) {
        post({ type: 'OUTPUT', runId, text, stream: 'stderr' });
      }
      return buf.length;
    },
  });

  const dictCtor = pyodide.globals.get('dict');
  const ns = dictCtor();

  try {
    resetTurtleRuntime?.();
    ns.set('__name__', '__main__');
    bindRunInput?.(jsArcheInput, ns);

    if (stepMode && runStepCode) {
      runStepCode(codeToExecute, ns);
    } else {
      pyodide.runPython(codeToExecute, { globals: ns });
    }

    flushTurtleRuntime?.();

    const remainingOut = stdoutDecoder.decode();
    if (remainingOut) {
      post({ type: 'OUTPUT', runId, text: remainingOut, stream: 'stdout' });
    }
    const remainingErr = stderrDecoder.decode();
    if (remainingErr) {
      post({ type: 'OUTPUT', runId, text: remainingErr, stream: 'stderr' });
    }

    post({ type: 'COMPLETED', runId });
  } catch (err) {
    try {
      if (isKeyboardInterruptError(err)) {
        post({ type: 'STOPPED', runId });
      } else {
        const raw = err instanceof Error ? err.message : String(err);
        const parsedRuntimeErr = parsePythonErrorFromTraceback(raw);
        const runtimeOutcome = getForgivingEngine().evaluateRuntimeError(
          codeToExecute,
          parsedRuntimeErr
        );
        post({ type: 'FORGIVING_OUTCOME', runId, outcome: runtimeOutcome });
        const headline =
          runtimeOutcome.kind === 'directory_match'
            ? (runtimeOutcome.message ?? 'Runtime error.')
            : runtimeOutcome.kind === 'unresolved'
              ? runtimeOutcome.message
              : 'Runtime error.';
        // Route through the single funnel: headline only (no raw Python message as headline)
        post({
          type: 'OUTPUT',
          runId,
          text: `${headline}\n`,
          stream: 'stderr',
        });
        post({ type: 'COMPLETED', runId });
      }
    } catch (formatErr) {
      post({
        type: 'OUTPUT',
        runId,
        text: `${formatErr instanceof Error ? formatErr.message : 'Runtime error'}\n`,
        stream: 'stderr',
      });
      post({ type: 'COMPLETED', runId });
    }
  } finally {
    try {
      ns.destroy();
    } catch {
      // Ignore proxy cleanup errors after severe runtime faults.
    }
    try {
      (dictCtor as unknown as { destroy?: () => void }).destroy?.();
    } catch {
      // Ignore proxy cleanup errors.
    }
  }
}

self.onmessage = (event: MessageEvent<RunnerWorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'INIT') {
      sharedInputBuffer = msg.sharedInputBuffer;
      inputCtrl = new Int32Array(sharedInputBuffer);
      debugCtrl = msg.sharedDebugBuffer ? new Int32Array(msg.sharedDebugBuffer) : null;
      interruptView = new Uint8Array(msg.interruptBuffer);
      void initPyodide(msg.languageId);
      return;
    }

    if (msg.type === 'RUN') {
      executePython(msg.runId, msg.code, Boolean(msg.stepMode), msg.strictnessLevel ?? 'standard');
    }
  } catch (err) {
    post({
      type: 'ERROR',
      runId: activeRunId,
      message: `${err instanceof Error ? err.message : 'Runner error'}\n`,
    });
  }
};
