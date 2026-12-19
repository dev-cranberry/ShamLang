import type { Extension } from '@codemirror/state';
import type { ForgivingOutcome, StrictnessLevel } from '../forgiving/types';
import type { AnalysisDeviation, GraphicsCommand, StepSnapshot } from '../workers/protocol';

export type RunStatus = 'idle' | 'running' | 'waiting_input';

export interface AnalysisResult {
  deviations: AnalysisDeviation[];
}

export interface OutputChunk {
  text: string;
  stream: 'stdout' | 'stderr' | 'system';
}

export interface ForgivingEvaluationSummary {
  runId: number;
  shouldRun: boolean;
  attemptScore: number;
  deductions: Array<{ title: string; points: number; line: number; exemptFromCap?: boolean }>;
  budgetExhausted: boolean;
}

export type Unsubscribe = () => void;

/**
 * Language-agnostic runtime and tolerance contract.
 * UI components depend exclusively on this interface; concrete packs
 * (MockPythonPack, future PyodidePack, JavaPack) are injected from outside.
 */
export interface LanguagePack {
  readonly id: string;
  readonly displayName: string;
  readonly defaultFileName: string;
  readonly defaultCode: string;

  /** Optional CodeMirror language extension supplied by the pack. */
  getSyntaxExtension?(): Extension;

  /** Analyses code and returns tolerated deviations for inline UI + Understand panel. */
  analyse(code: string): Promise<AnalysisResult>;

  /** Starts execution of the provided code. */
  run(code: string): Promise<void>;

  /** Stops active execution immediately, including while waiting for input. */
  stop(): void;

  /** Subscribes to mid-run input requests; returns an unsubscribe function. */
  onInputRequest(listener: (promptText: string) => void): Unsubscribe;

  /** Supplies user-entered text in response to the latest input request. */
  provideInput(text: string): void;

  /** Subscribes to output chunks emitted by the runner. */
  onOutput(listener: (chunk: OutputChunk) => void): Unsubscribe;

  /** Subscribes to batched generic graphics commands (optional per pack). */
  onGraphics?(listener: (commands: GraphicsCommand[]) => void): Unsubscribe;

  /** Subscribes to runner lifecycle state changes. */
  onStatusChange(listener: (status: RunStatus) => void): Unsubscribe;

  /** Starts execution in step-through mode, paused before the first line. */
  startStep?(code: string): Promise<void>;

  /** Advances execution by one line in step mode. */
  stepNext?(): void;

  /** Resumes normal execution from step mode until completion or error. */
  stepContinue?(): void;

  /** Runs in step mode until the specified 1-based line is reached. */
  runToLine?(line: number): void;

  /** Subscribes to step-mode pause snapshots. */
  onStepPaused?(listener: (snapshot: StepSnapshot) => void): Unsubscribe;

  /** Sets the internal strictness level ('gentle' | 'standard' | 'strict'). */
  setStrictnessLevel?(level: StrictnessLevel): void;

  /** Subscribes to forgiving engine outcomes emitted during execution. */
  onForgivingOutcome?(listener: (outcome: ForgivingOutcome) => void): Unsubscribe;

  /** Subscribes to per-run forgiving evaluation summaries (attemptScore, shouldRun). */
  onForgivingEvaluation?(
    listener: (summary: ForgivingEvaluationSummary) => void
  ): Unsubscribe;

  /** Releases any underlying workers or timers. */
  dispose?(): void;
}
