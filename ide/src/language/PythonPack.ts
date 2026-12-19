import { python } from '@codemirror/lang-python';
import type { Extension } from '@codemirror/state';
import type { ForgivingOutcome, StrictnessLevel } from '../forgiving/types';
import type {
  AnalysisDeviation,
  AnalysisWorkerResponse,
  GraphicsCommand,
  RunnerWorkerResponse,
  StepSnapshot,
  ToleranceDeviation,
} from '../workers/protocol';
import type {
  AnalysisResult,
  ForgivingEvaluationSummary,
  LanguagePack,
  OutputChunk,
  RunStatus,
  Unsubscribe,
} from './LanguagePack';

const SHARED_INPUT_BYTES = 64 * 1024;
const INPUT_STATE_WAIT = 0;
const INPUT_STATE_READY = 1;
const INPUT_STATE_CANCELLED = 2;

const EXECUTION_TIMEOUT_MS = 10_000;
const STOP_FALLBACK_TIMEOUT_MS = 1_000;

const DEBUG_WAIT = 0;
const DEBUG_STEP = 1;
const DEBUG_CONTINUE = 2;
const DEBUG_STOP = 3;
const DEBUG_RUN_TO_LINE = 4;

type PyodideLoadState = 'loading' | 'ready' | 'error';
type StopReason = 'none' | 'user' | 'timeout';

interface PendingAnalysis {
  resolve: (result: { deviations: ToleranceDeviation[]; interpretedCode: string }) => void;
  reject: (reason?: unknown) => void;
}

/**
 * Real Python LanguagePack backed by Pyodide in a dedicated runner Web Worker
 * and tolerance analysis in an analysis Web Worker.
 */
export class PythonPack implements LanguagePack {
  readonly id = 'python-pyodide';
  readonly displayName = 'Python';
  readonly defaultFileName = 'shamlang.py';
  readonly defaultCode = '# Type your code here, don\'t worry about the syntax!\n';

  private inputListeners = new Set<(promptText: string) => void>();
  private outputListeners = new Set<(chunk: OutputChunk) => void>();
  private graphicsListeners = new Set<(commands: GraphicsCommand[]) => void>();
  private stepListeners = new Set<(snapshot: StepSnapshot) => void>();
  private statusListeners = new Set<(status: RunStatus) => void>();
  private forgivingListeners = new Set<(outcome: ForgivingOutcome) => void>();
  private forgivingEvaluationListeners = new Set<
    (summary: ForgivingEvaluationSummary) => void
  >();
  private strictnessLevel: StrictnessLevel = 'standard';

  private analysisWorker: Worker | null = null;
  private analysisSeq = 0;
  private pendingAnalyses = new Map<number, PendingAnalysis>();

  private runnerWorker: Worker | null = null;
  private sharedInputBuffer: SharedArrayBuffer | null = null;
  private inputCtrl: Int32Array | null = null;
  private sharedDebugBuffer: SharedArrayBuffer | null = null;
  private debugCtrl: Int32Array | null = null;
  private interruptBuffer: SharedArrayBuffer | null = null;
  private interruptView: Uint8Array | null = null;

  private loadState: PyodideLoadState = 'loading';
  private loadErrorMessage: string | null = null;
  private hasNotifiedLoading = false;

  private activeRunId = 0;
  private isExecuting = false;
  private queuedRun: { runId: number; code: string; stepMode: boolean } | null = null;
  private stopReason: StopReason = 'none';

  private executionTimerId: number | null = null;
  private stopFallbackTimerId: number | null = null;
  private remainingBudgetMs = EXECUTION_TIMEOUT_MS;
  private lastRunResumedAt = 0;

  private disposed = false;

  constructor() {
    if (typeof SharedArrayBuffer !== 'undefined') {
      this.sharedInputBuffer = new SharedArrayBuffer(SHARED_INPUT_BYTES);
      this.inputCtrl = new Int32Array(this.sharedInputBuffer);
      this.sharedDebugBuffer = new SharedArrayBuffer(16);
      this.debugCtrl = new Int32Array(this.sharedDebugBuffer);
      this.interruptBuffer = new SharedArrayBuffer(1);
      this.interruptView = new Uint8Array(this.interruptBuffer);
    }

    // Spawn workers after initial render microtask so editor mounts without delay.
    if (typeof Worker !== 'undefined') {
      queueMicrotask(() => {
        if (this.disposed) return;
        this.initAnalysisWorker();
        this.spawnRunnerWorker();
      });
    }
  }

  getSyntaxExtension(): Extension {
    return python();
  }

  async analyse(code: string): Promise<AnalysisResult> {
    const { deviations } = await this.runAnalysisWorker(code);
    return {
      deviations: deviations.map((d) => this.toAnalysisDeviation(d)),
    };
  }

  async run(code: string): Promise<void> {
    return this.startExecution(code, false);
  }

  async startStep(code: string): Promise<void> {
    return this.startExecution(code, true);
  }

  stepNext(): void {
    this.sendDebugAction(DEBUG_STEP, 0);
  }

  stepContinue(): void {
    this.sendDebugAction(DEBUG_CONTINUE, 0);
  }

  runToLine(line: number): void {
    this.sendDebugAction(DEBUG_RUN_TO_LINE, line);
  }

  onStepPaused(listener: (snapshot: StepSnapshot) => void): Unsubscribe {
    this.stepListeners.add(listener);
    return () => {
      this.stepListeners.delete(listener);
    };
  }

  setStrictnessLevel(level: StrictnessLevel): void {
    this.strictnessLevel = level;
  }

  onForgivingOutcome(listener: (outcome: ForgivingOutcome) => void): Unsubscribe {
    this.forgivingListeners.add(listener);
    return () => {
      this.forgivingListeners.delete(listener);
    };
  }

  onForgivingEvaluation(
    listener: (summary: ForgivingEvaluationSummary) => void
  ): Unsubscribe {
    this.forgivingEvaluationListeners.add(listener);
    return () => {
      this.forgivingEvaluationListeners.delete(listener);
    };
  }

  private sendDebugAction(action: number, targetLine: number): void {
    if (!this.debugCtrl || !this.isExecuting) return;
    Atomics.store(this.debugCtrl, 1, targetLine);
    Atomics.store(this.debugCtrl, 0, action);
    Atomics.notify(this.debugCtrl, 0, 1);
    this.resumeExecutionBudgetTimer();
  }

  private async startExecution(code: string, stepMode: boolean): Promise<void> {
    if (typeof SharedArrayBuffer === 'undefined') {
      this.emitOutput({
        text: 'SharedArrayBuffer is unavailable (missing COOP/COEP headers).\n',
        stream: 'stderr',
      });
      this.emitStatus('idle');
      return;
    }

    if (this.isExecuting || this.queuedRun !== null) {
      this.stop();
    }

    const runId = ++this.activeRunId;
    this.stopReason = 'none';
    this.emitStatus('running');

    if (this.loadState === 'error') {
      this.emitOutput({
        text: `${this.loadErrorMessage ?? 'Python runtime failed to load.'}\n`,
        stream: 'stderr',
      });
      this.emitStatus('idle');
      return;
    }

    if (this.loadState === 'loading') {
      this.queuedRun = { runId, code, stepMode };
      this.emitOutput({
        text: 'See your Output Here!\n',
        stream: 'system',
      });
      return;
    }

    await this.dispatchRun(runId, code, stepMode);
  }

  stop(): void {
    // Cancel queued run if still loading Pyodide.
    if (this.queuedRun !== null) {
      this.queuedRun = null;
      this.activeRunId += 1;
      this.emitOutput({ text: '[Stopped]\n', stream: 'system' });
      this.emitStatus('idle');
      return;
    }

    if (!this.isExecuting) {
      this.emitStatus('idle');
      return;
    }

    this.stopReason = 'user';
    this.triggerWorkerInterrupt();
  }

  onInputRequest(listener: (promptText: string) => void): Unsubscribe {
    this.inputListeners.add(listener);
    return () => {
      this.inputListeners.delete(listener);
    };
  }

  provideInput(text: string): void {
    if (!this.sharedInputBuffer || !this.inputCtrl) return;

    const encoded = new TextEncoder().encode(text);
    const maxBytes = this.sharedInputBuffer.byteLength - 8;
    const clamped = encoded.byteLength > maxBytes ? encoded.subarray(0, maxBytes) : encoded;

    new Uint8Array(this.sharedInputBuffer, 8, clamped.byteLength).set(clamped);
    Atomics.store(this.inputCtrl, 1, clamped.byteLength);
    Atomics.store(this.inputCtrl, 0, INPUT_STATE_READY);
    Atomics.notify(this.inputCtrl, 0, 1);

    this.emitStatus('running');
    this.resumeExecutionBudgetTimer();
  }

  onOutput(listener: (chunk: OutputChunk) => void): Unsubscribe {
    this.outputListeners.add(listener);
    if (this.loadState === 'loading' && !this.hasNotifiedLoading) {
      this.hasNotifiedLoading = true;
      listener({ text: 'See your Output Here!\n', stream: 'system' });
    }
    return () => {
      this.outputListeners.delete(listener);
    };
  }

  onGraphics(listener: (commands: GraphicsCommand[]) => void): Unsubscribe {
    this.graphicsListeners.add(listener);
    return () => {
      this.graphicsListeners.delete(listener);
    };
  }

  onStatusChange(listener: (status: RunStatus) => void): Unsubscribe {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
    this.analysisWorker?.terminate();
    this.runnerWorker?.terminate();
    this.analysisWorker = null;
    this.runnerWorker = null;
    for (const pending of this.pendingAnalyses.values()) {
      pending.reject(new Error('Disposed'));
    }
    this.pendingAnalyses.clear();
  }

  private initAnalysisWorker(): void {
    const worker = new Worker(
      new URL('../workers/analysis.worker.ts', import.meta.url),
      { type: 'module' },
    );

    worker.onmessage = (event: MessageEvent<AnalysisWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'RESULT') {
        const pending = this.pendingAnalyses.get(msg.requestId);
        if (pending) {
          this.pendingAnalyses.delete(msg.requestId);
          pending.resolve({
            deviations: msg.deviations,
            interpretedCode: msg.interpretedCode,
          });
        }
      } else if (msg.type === 'ERROR') {
        const pending = this.pendingAnalyses.get(msg.requestId);
        if (pending) {
          this.pendingAnalyses.delete(msg.requestId);
          pending.resolve({ deviations: [], interpretedCode: '' });
        }
      }
    };

    worker.postMessage({ type: 'INIT', languageId: this.id });
    this.analysisWorker = worker;
  }

  private spawnRunnerWorker(): void {
    this.loadState = 'loading';
    this.loadErrorMessage = null;

    const worker = new Worker(
      new URL('../workers/runner.worker.ts', import.meta.url),
      { type: 'module' },
    );

    worker.onmessage = (event: MessageEvent<RunnerWorkerResponse>) => {
      this.handleRunnerMessage(event.data);
    };

    worker.onerror = (err) => {
      const wasRunning = this.isExecuting;
      const msg = err.message || 'Runner worker crashed';
      this.finishExecution();
      this.emitOutput({ text: `${msg}\n`, stream: 'stderr' });
      this.emitStatus('idle');

      // Always terminate and respawn a crashed execution worker so subsequent runs recover.
      if (wasRunning || this.loadState === 'ready') {
        this.runnerWorker?.terminate();
        this.runnerWorker = null;
        if (!this.disposed) {
          this.spawnRunnerWorker();
        }
      } else {
        this.loadState = 'error';
        this.loadErrorMessage = msg;
      }
    };

    if (this.sharedInputBuffer && this.interruptBuffer) {
      worker.postMessage({
        type: 'INIT',
        languageId: this.id,
        sharedInputBuffer: this.sharedInputBuffer,
        interruptBuffer: this.interruptBuffer,
        sharedDebugBuffer: this.sharedDebugBuffer ?? undefined,
      });
    }

    this.runnerWorker = worker;
  }

  private handleRunnerMessage(msg: RunnerWorkerResponse): void {
    if (msg.type === 'LOADING') {
      this.loadState = 'loading';
      return;
    }

    if (msg.type === 'READY') {
      this.loadState = 'ready';
      if (this.queuedRun !== null) {
        const { runId, code, stepMode } = this.queuedRun;
        this.queuedRun = null;
        if (runId === this.activeRunId) {
          void this.dispatchRun(runId, code, stepMode);
        }
      }
      return;
    }

    if (msg.type === 'LOAD_ERROR') {
      this.loadState = 'error';
      this.loadErrorMessage = msg.message;
      if (this.queuedRun !== null) {
        this.queuedRun = null;
        this.emitOutput({ text: `${msg.message}\n`, stream: 'stderr' });
        this.emitStatus('idle');
      }
      return;
    }

    if (msg.runId !== this.activeRunId) {
      return;
    }

    if (msg.type === 'OUTPUT') {
      this.emitOutput({ text: msg.text, stream: msg.stream });
      return;
    }

    if (msg.type === 'GRAPHICS') {
      for (const listener of this.graphicsListeners) {
        listener(msg.commands);
      }
      return;
    }

    if (msg.type === 'STEP_PAUSED') {
      this.pauseExecutionBudgetTimer();
      for (const listener of this.stepListeners) {
        listener(msg.snapshot);
      }
      return;
    }

    if (msg.type === 'INPUT_REQUEST') {
      this.pauseExecutionBudgetTimer();
      this.emitStatus('waiting_input');
      for (const listener of this.inputListeners) {
        listener(msg.promptText);
      }
      return;
    }

    if (msg.type === 'FORGIVING_OUTCOME') {
      for (const listener of this.forgivingListeners) {
        listener(msg.outcome);
      }
      if (this.forgivingListeners.size === 0) {
        const o = msg.outcome;
        if (o.kind === 'directory_match') {
          if (o.decision === 'warn' && o.message) {
            this.emitOutput({ text: `Line ${o.line}: ${o.message}\n`, stream: 'system' });
          } else if (o.decision === 'refuse' && o.message) {
            this.emitOutput({ text: `Line ${o.line}: ${o.message}\n`, stream: 'stderr' });
          }
        } else if (o.kind === 'generic_repair') {
          this.emitOutput({
            text: `Line ${o.line}: ${o.promptTitle} (${o.diff.after})\n`,
            stream: 'system',
          });
        } else if (o.kind === 'unresolved') {
          this.emitOutput({ text: `${o.message}\n`, stream: 'stderr' });
        }
      }
      return;
    }

    if (msg.type === 'FORGIVING_EVALUATION') {
      const summary: ForgivingEvaluationSummary = {
        runId: msg.runId,
        shouldRun: msg.shouldRun,
        attemptScore: msg.attemptScore,
        deductions: msg.deductions,
        budgetExhausted: msg.budgetExhausted,
      };
      for (const listener of this.forgivingEvaluationListeners) {
        listener(summary);
      }
      return;
    }

    if (msg.type === 'STOPPED') {
      const reason = this.stopReason;
      this.finishExecution();
      this.emitTerminationNotice(reason);
      this.emitStatus('idle');
      return;
    }

    if (msg.type === 'COMPLETED') {
      const reason = this.stopReason;
      this.finishExecution();
      if (reason !== 'none') {
        this.emitTerminationNotice(reason);
      }
      this.emitStatus('idle');
      return;
    }

    if (msg.type === 'ERROR') {
      this.finishExecution();
      this.emitOutput({ text: msg.message, stream: 'stderr' });
      this.emitStatus('idle');
    }
  }

  private async runAnalysisWorker(
    code: string,
  ): Promise<{ deviations: ToleranceDeviation[]; interpretedCode: string }> {
    if (!this.analysisWorker) {
      return { deviations: [], interpretedCode: code };
    }

    const requestId = ++this.analysisSeq;
    return new Promise((resolve, reject) => {
      this.pendingAnalyses.set(requestId, { resolve, reject });
      this.analysisWorker!.postMessage({
        type: 'ANALYSE',
        requestId,
        code,
      });
    });
  }

  private async dispatchRun(runId: number, originalCode: string, stepMode = false): Promise<void> {
    if (!this.runnerWorker || runId !== this.activeRunId) {
      return;
    }

    const analysis = await this.runAnalysisWorker(originalCode);
    if (runId !== this.activeRunId || this.disposed) {
      return;
    }

    const codeToRun = analysis.interpretedCode || originalCode;
    this.isExecuting = true;
    this.stopReason = 'none';
    this.remainingBudgetMs = EXECUTION_TIMEOUT_MS;
    if (this.interruptView) {
      this.interruptView[0] = 0;
    }
    if (this.inputCtrl) {
      Atomics.store(this.inputCtrl, 0, INPUT_STATE_WAIT);
    }
    if (this.debugCtrl) {
      Atomics.store(this.debugCtrl, 0, DEBUG_WAIT);
      Atomics.store(this.debugCtrl, 1, 0);
    }

    this.resumeExecutionBudgetTimer();
    this.runnerWorker.postMessage({
      type: 'RUN',
      runId,
      code: codeToRun,
      stepMode,
      strictnessLevel: this.strictnessLevel,
    });
  }

  private triggerWorkerInterrupt(): void {
    this.clearExecutionTimer();

    if (this.interruptView) {
      this.interruptView[0] = 2;
    }
    if (this.inputCtrl) {
      Atomics.store(this.inputCtrl, 0, INPUT_STATE_CANCELLED);
      Atomics.notify(this.inputCtrl, 0, 1);
    }
    if (this.debugCtrl) {
      Atomics.store(this.debugCtrl, 0, DEBUG_STOP);
      Atomics.notify(this.debugCtrl, 0, 1);
    }

    if (this.stopFallbackTimerId !== null) {
      window.clearTimeout(this.stopFallbackTimerId);
    }

    // Fall back to terminating and respawning the worker if interrupt doesn't finish in 1 s.
    this.stopFallbackTimerId = window.setTimeout(() => {
      this.stopFallbackTimerId = null;
      if (!this.isExecuting) return;

      const reason = this.stopReason;
      this.activeRunId += 1;
      this.finishExecution();

      this.runnerWorker?.terminate();
      this.runnerWorker = null;
      this.emitTerminationNotice(reason);
      this.emitStatus('idle');

      if (!this.disposed) {
        this.spawnRunnerWorker();
      }
    }, STOP_FALLBACK_TIMEOUT_MS);
  }

  private resumeExecutionBudgetTimer(): void {
    this.clearExecutionTimer();
    if (!this.isExecuting) return;

    this.lastRunResumedAt = performance.now();
    const delay = Math.max(0, this.remainingBudgetMs);

    this.executionTimerId = window.setTimeout(() => {
      this.executionTimerId = null;
      if (!this.isExecuting) return;
      this.stopReason = 'timeout';
      this.triggerWorkerInterrupt();
    }, delay);
  }

  private pauseExecutionBudgetTimer(): void {
    if (this.executionTimerId !== null) {
      const elapsed = performance.now() - this.lastRunResumedAt;
      this.remainingBudgetMs = Math.max(0, this.remainingBudgetMs - elapsed);
      window.clearTimeout(this.executionTimerId);
      this.executionTimerId = null;
    }
  }

  private clearExecutionTimer(): void {
    if (this.executionTimerId !== null) {
      window.clearTimeout(this.executionTimerId);
      this.executionTimerId = null;
    }
  }

  private clearTimers(): void {
    this.clearExecutionTimer();
    if (this.stopFallbackTimerId !== null) {
      window.clearTimeout(this.stopFallbackTimerId);
      this.stopFallbackTimerId = null;
    }
  }

  private finishExecution(): void {
    this.isExecuting = false;
    this.stopReason = 'none';
    this.clearTimers();
  }

  private emitTerminationNotice(reason: StopReason): void {
    if (reason === 'timeout') {
      this.emitOutput({
        text: 'Your program ran too long, maybe a loop that never ends\n',
        stream: 'stderr',
      });
    } else {
      this.emitOutput({ text: '[Stopped]\n', stream: 'system' });
    }
  }

  private toAnalysisDeviation(d: ToleranceDeviation): AnalysisDeviation {
    return {
      id: `dev-${d.line}-${d.start}`,
      line: d.line,
      from: d.start,
      to: d.end,
      typed: d.original,
      understood: d.understoodAs,
      explanation: `Interpreted ${d.original}() as ${d.understoodAs}() (edit distance 1).`,
    };
  }

  private emitOutput(chunk: OutputChunk): void {
    for (const listener of this.outputListeners) {
      listener(chunk);
    }
  }

  private emitStatus(status: RunStatus): void {
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }
}
