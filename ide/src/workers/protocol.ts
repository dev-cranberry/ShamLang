/** Typed message contracts for the Analysis and Runner Web Workers. */

import type { ForgivingOutcome, StrictnessLevel } from '../forgiving/types';

export interface AnalysisDeviation {
  id: string;
  /** 1-based line number in the document */
  line: number;
  /** 0-based start offset in the document */
  from: number;
  /** 0-based end offset in the document */
  to: number;
  /** (a) What the student literally typed */
  typed: string;
  /** (b) What the tolerance engine understood */
  understood: string;
  /** (c) Short explanation for the Understand panel */
  explanation: string;
  /** Optional confidence/match score shown in the callout */
  score?: string;
}

export interface ToleranceDeviation {
  line: number;
  start: number;
  end: number;
  original: string;
  understoodAs: string;
}

export type AnalysisWorkerRequest =
  | { type: 'INIT'; languageId: string }
  | { type: 'ANALYSE'; requestId: number; code: string }
  | { type: 'DISPOSE' };

export type AnalysisWorkerResponse =
  | { type: 'READY'; languageId: string }
  | {
      type: 'RESULT';
      requestId: number;
      deviations: ToleranceDeviation[];
      interpretedCode: string;
    }
  | { type: 'ERROR'; requestId: number; message: string };

export type DebugAction = 'step' | 'continue' | 'stop' | 'run_to_line';

export interface VariableSnapshot {
  name: string;
  value: string;
  type: string;
  changed?: boolean;
}

export interface CallFrameSnapshot {
  functionName: string;
  variables: VariableSnapshot[];
}

export interface StepSnapshot {
  line: number;
  callStack: CallFrameSnapshot[];
  isDelta?: boolean;
}

export type RunnerWorkerRequest =
  | {
      type: 'INIT';
      languageId: string;
      sharedInputBuffer: SharedArrayBuffer;
      interruptBuffer: SharedArrayBuffer;
      sharedDebugBuffer?: SharedArrayBuffer;
    }
  | { type: 'RUN'; runId: number; code: string; stepMode?: boolean; strictnessLevel?: StrictnessLevel };

export type TurtleShape = 'classic' | 'arrow' | 'turtle' | 'circle' | 'square' | 'triangle' | 'blank';

export type GraphicsCommand =
  | {
      kind: 'line';
      turtleId: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      heading: number;
      color: string;
      width: number;
      visible: boolean;
      shape: TurtleShape;
      fillColor: string;
      speed: number;
    }
  | {
      kind: 'move';
      turtleId: string;
      x: number;
      y: number;
      heading: number;
      visible: boolean;
      shape: TurtleShape;
      penColor: string;
      fillColor: string;
      speed: number;
    }
  | {
      kind: 'dot';
      turtleId: string;
      x: number;
      y: number;
      size: number;
      color: string;
      speed: number;
    }
  | {
      kind: 'fill_polygon';
      points: [number, number][];
      color: string;
    }
  | {
      kind: 'write';
      turtleId: string;
      x: number;
      y: number;
      text: string;
      font: string;
      align: 'left' | 'center' | 'right';
      color: string;
      speed: number;
    }
  | {
      kind: 'stamp';
      turtleId: string;
      x: number;
      y: number;
      heading: number;
      shape: TurtleShape;
      penColor: string;
      fillColor: string;
      speed: number;
    }
  | {
      kind: 'turtle_state';
      turtleId: string;
      x: number;
      y: number;
      heading: number;
      visible: boolean;
      shape: TurtleShape;
      penColor: string;
      fillColor: string;
      speed: number;
    }
  | { kind: 'clear_turtle'; turtleId: string }
  | { kind: 'clear_all' }
  | { kind: 'bgcolor'; color: string }
  | { kind: 'title'; text: string }
  | { kind: 'listen' }
  | { kind: 'done' };

export type RunnerWorkerResponse =
  | { type: 'LOADING' }
  | { type: 'READY'; languageId: string }
  | { type: 'LOAD_ERROR'; message: string }
  | { type: 'OUTPUT'; runId: number; text: string; stream: 'stdout' | 'stderr' }
  | { type: 'GRAPHICS'; runId: number; commands: GraphicsCommand[] }
  | { type: 'STEP_PAUSED'; runId: number; snapshot: StepSnapshot }
  | { type: 'INPUT_REQUEST'; runId: number; promptText: string }
  | { type: 'FORGIVING_OUTCOME'; runId: number; outcome: ForgivingOutcome }
  | {
      type: 'FORGIVING_EVALUATION';
      runId: number;
      shouldRun: boolean;
      attemptScore: number;
      deductions: Array<{ title: string; points: number; line: number; exemptFromCap?: boolean }>;
      budgetExhausted: boolean;
    }
  | { type: 'COMPLETED'; runId: number }
  | { type: 'STOPPED'; runId: number }
  | { type: 'ERROR'; runId: number; message: string };
