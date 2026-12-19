import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import type { OutputChunk, RunStatus } from '../language/LanguagePack';
import { formatPythonError } from '../language/errorFormatter';
import type { ForgivingOutcome, LineDiff } from '../forgiving/types';
import { MESSAGES } from '../forgiving/messages';
import {
  SHOW_DIRECTORY_EXPLANATIONS,
  buildMechanicalDialogRow,
} from '../forgiving/fixType';
import type { RunScoreSummary } from '../forgiving/scoring';
import type { CallFrameSnapshot } from '../workers/protocol';
import { GraphicsPanel, type GraphicsPanelHandle } from './GraphicsPanel';
import { VariablesPanel } from './VariablesPanel';

interface RunPanelProps {
  outputChunks: OutputChunk[];
  status: RunStatus;
  pendingPrompt: string | null;
  hasGraphics: boolean;
  graphicsRef: RefObject<GraphicsPanelHandle | null>;
  onGraphicsPlaybackChange: (isPlaying: boolean) => void;
  onClearGraphics: () => void;
  isStepMode: boolean;
  stepLine: number | null;
  isStepPlaying: boolean;
  callStack: CallFrameSnapshot[];
  supportsStep: boolean;
  onRun: () => void;
  onStartStep: () => void;
  onStepNext: () => void;
  onToggleStepPlay: () => void;
  onStepContinue: () => void;
  onStop: () => void;
  onClear: () => void;
  onSubmitInput: (text: string) => void;
  forgivingOutcomes?: ForgivingOutcome[];
  scoreSummary?: RunScoreSummary | null;
  episodeTotal?: number;
  wasBlocked?: boolean;
  runtimeErrorLine?: number | null;
  onApplyDiff?: (diff: LineDiff, runAfterApply: boolean) => void;
}

/**
 * Run zone: Output header bar with Run/Step/Stop actions,
 * Graphics canvas, Variables panel, and the output stream.
 */
export function RunPanel({
  outputChunks,
  status,
  pendingPrompt,
  hasGraphics,
  graphicsRef,
  onGraphicsPlaybackChange,
  onClearGraphics,
  isStepMode,
  stepLine,
  isStepPlaying,
  callStack,
  supportsStep,
  onRun,
  onStartStep,
  onStepNext,
  onToggleStepPlay,
  onStepContinue,
  onStop,
  onClear,
  onSubmitInput,
  forgivingOutcomes = [],
  scoreSummary = null,
  episodeTotal = 100,
  wasBlocked = false,
  runtimeErrorLine = null,
  onApplyDiff: _onApplyDiff,
}: RunPanelProps) {
  const [inputValue, setInputValue] = useState('');
  const [copied, setCopied] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [clickedBtn, setClickedBtn] = useState<'run' | 'steps' | 'stop' | null>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const outputBodyRef = useRef<HTMLDivElement | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const inputId = useId();

  const isWaitingForInput = pendingPrompt !== null;
  const isRunning = status === 'running' || status === 'waiting_input';
  const isRunActive = clickedBtn === 'run' || (isRunning && !isStepMode);
  const isStepsActive = clickedBtn === 'steps' || isStepMode;
  const isStopActive = clickedBtn === 'stop';

  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  const flashButton = (btn: 'run' | 'steps' | 'stop') => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
    }
    setClickedBtn(btn);
    clickTimerRef.current = window.setTimeout(() => {
      setClickedBtn(null);
      clickTimerRef.current = null;
    }, 500);
  };

  const statusLabel = isStepMode
    ? stepLine !== null
      ? `Line ${stepLine}`
      : 'Paused'
    : status === 'waiting_input'
      ? 'Input'
      : status === 'running'
        ? 'Running'
        : '';

  // Focus the inline input immediately upon mount and keep it scrolled above mobile keyboards.
  useEffect(() => {
    if (!isWaitingForInput) {
      setInputValue('');
      return;
    }

    const frame = requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus({ preventScroll: false });
        el.scrollIntoView({ block: 'nearest' });
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [isWaitingForInput, pendingPrompt]);

  // Track visualViewport to keep inline input visible above soft keyboards on mobile/tablet.
  useEffect(() => {
    if (!isWaitingForInput || typeof window === 'undefined' || !window.visualViewport) {
      setKeyboardInset(0);
      return;
    }

    const vv = window.visualViewport;
    const syncViewport = () => {
      const occluded = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
      setKeyboardInset(Math.round(occluded));
      inputRef.current?.scrollIntoView({ block: 'nearest' });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);

    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      setKeyboardInset(0);
    };
  }, [isWaitingForInput]);

  // Scroll output to bottom as new output arrives.
  useEffect(() => {
    const body = outputBodyRef.current;
    if (body) {
      body.scrollTop = body.scrollHeight;
    }
  }, [outputChunks, pendingPrompt]);

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();

    // IME-safe Enter guard (native isComposing + Safari keyCode 229 fallback).
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }

    const submitted = inputValue;
    setInputValue('');
    onSubmitInput(submitted);
  };

  const handleOutputMouseDown = () => {
    if (isWaitingForInput) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const handleCopyOutput = () => {
    const text = outputChunks.map((c) => c.text).join('');
    if (!text) return;
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  };

  const handleClearOutput = () => {
    onClear();
    setCleared(true);
    window.setTimeout(() => setCleared(false), 1400);
  };

  return (
    <section
      className="panel panel-run"
      aria-label="Run"
      data-running={isRunning ? 'true' : 'false'}
      data-waiting-input={isWaitingForInput ? 'true' : 'false'}
    >
      <div className="panel-header run-header">
        <div className="run-header-title-group">
          {!isStepMode ? <h2 className="panel-title">Output</h2> : null}
          {statusLabel ? (
            <span className="run-status-pill" aria-live="polite">
              <span className="run-status-dot" aria-hidden="true" />
              {statusLabel}
            </span>
          ) : null}
        </div>

        <div className="run-actions">
          <button
            type="button"
            className={`run-icon-btn copy-btn icon-btn-copy${copied ? ' copied' : ''}`}
            onClick={handleCopyOutput}
            disabled={outputChunks.length === 0}
            aria-label={copied ? 'Copied output' : 'Copy output'}
            title={copied ? 'Copied' : 'Copy output'}
          >
            <span className="copy-icon" aria-hidden="true">
              <span className="material-symbols-outlined ic-copy">content_copy</span>
              <span className="material-symbols-outlined ic-check">check</span>
            </span>
          </button>

          <button
            type="button"
            className={`run-icon-btn copy-btn icon-btn-delete${cleared ? ' copied' : ''}`}
            onClick={handleClearOutput}
            disabled={outputChunks.length === 0 && !isWaitingForInput}
            aria-label={cleared ? 'Cleared output' : 'Clear output'}
            title={cleared ? 'Cleared' : 'Clear output'}
          >
            <span className="copy-icon" aria-hidden="true">
              <span className="material-symbols-outlined ic-copy">delete</span>
              <span className="material-symbols-outlined ic-check">check</span>
            </span>
          </button>
        </div>
      </div>

      <div
        className="run-output-viewport"
        style={keyboardInset > 0 ? { paddingBlockEnd: `${keyboardInset}px` } : undefined}
      >
        <GraphicsPanel
          ref={graphicsRef}
          isVisible={hasGraphics}
          onPlaybackChange={onGraphicsPlaybackChange}
          onClearScene={onClearGraphics}
        />

        <VariablesPanel isVisible={isStepMode} callStack={callStack} />

        <div
          ref={outputBodyRef}
          className={`run-output-body${isWaitingForInput ? ' is-shrunk' : ''}`}
          role="log"
          aria-live="polite"
          aria-label="Program output"
          onMouseDown={handleOutputMouseDown}
        >
          <pre className="run-output-pre">
            {outputChunks.map((chunk, idx) =>
              chunk.stream === 'stderr' ? (
                <StderrChunkItem key={idx} text={chunk.text} />
              ) : (
                <span key={idx} className={`output-chunk output-chunk-${chunk.stream}`}>
                  {chunk.text}
                </span>
              ),
            )}
            {status === 'idle'
              ? forgivingOutcomes.map((outcome, idx) =>
                  outcome.kind === 'unresolved' ? (
                    <div key={idx} className="forgiving-card forgiving-card-refuse">
                      <p className="forgiving-card-explain">{outcome.message}</p>
                    </div>
                  ) : null,
                )
              : null}
            {scoreSummary && status === 'idle' ? (
              <RunScoreCard
                summary={scoreSummary}
                episodeTotal={episodeTotal}
                wasBlocked={wasBlocked}
                runtimeErrorLine={runtimeErrorLine}
              />
            ) : null}
            {isWaitingForInput ? (
              <span className="inline-input-line">
                <label htmlFor={inputId} className="inline-input-prompt">
                  {pendingPrompt}
                </label>
                <input
                  id={inputId}
                  ref={inputRef}
                  type="text"
                  className="inline-input-field"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="send"
                />
              </span>
            ) : null}
          </pre>
        </div>

        <div
          className={`run-input-hint${isWaitingForInput ? ' is-visible' : ''}`}
          aria-hidden={!isWaitingForInput}
        >
          Press Enter to send input
        </div>
      </div>

      <div className="run-footer">
        {isStepMode ? (
          <button
            type="button"
            className="action-btn action-btn-secondary"
            onClick={onToggleStepPlay}
            aria-pressed={isStepPlaying}
            aria-label={isStepPlaying ? 'Pause auto-step' : 'Auto-step'}
          >
            <span>{isStepPlaying ? 'Pause' : 'Auto'}</span>
          </button>
        ) : null}

        <button
          type="button"
          className={`action-btn action-btn-run${isRunActive ? ' is-active' : ''}`}
          onClick={() => {
            flashButton('run');
            if (isStepMode) {
              onStepContinue();
            } else {
              onRun();
            }
          }}
          aria-label={isStepMode ? 'Finish' : isRunning ? 'Restart run' : 'Run code'}
        >
          <span>{isStepMode ? 'Finish' : 'Run'}</span>
        </button>

        {supportsStep ? (
          <button
            type="button"
            className={`action-btn action-btn-steps${isStepsActive ? ' is-active' : ''}`}
            onClick={() => {
              flashButton('steps');
              if (isStepMode) {
                onStepNext();
              } else {
                onStartStep();
              }
            }}
            aria-label={isStepMode ? 'Next step' : 'Step through code'}
          >
            <span>{isStepMode ? 'Next' : 'Show Steps'}</span>
          </button>
        ) : null}

        <button
          type="button"
          className={`action-btn action-btn-stop${isStopActive ? ' is-active' : ''}`}
          onClick={() => {
            flashButton('stop');
            onStop();
          }}
          aria-label="Stop execution"
        >
          <span>Stop</span>
        </button>
      </div>
    </section>
  );
}

function StderrChunkItem({ text }: { text: string }) {
  const [showDetails, setShowDetails] = useState(false);
  const parsed = formatPythonError(text);

  return (
    <span className="output-chunk output-chunk-stderr error-summary-block">
      <span className="error-summary-line">
        <span>{parsed.shortMessage}</span>
        {parsed.errorType ? (
          <span className="error-type-badge">{parsed.errorType}</span>
        ) : null}
        {parsed.rawTraceback ? (
          <button
            type="button"
            className="error-details-toggle"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
          >
            {showDetails ? 'Hide details' : 'Show details'}
          </button>
        ) : null}
      </span>
      {showDetails && parsed.rawTraceback ? (
        <span className="error-raw-traceback">{parsed.rawTraceback}</span>
      ) : null}
    </span>
  );
}

// Repair dialog is rendered solely on the editor side; output panel shows block message + score only.
void SHOW_DIRECTORY_EXPLANATIONS;
void buildMechanicalDialogRow;

function RunScoreCard({
  summary,
  episodeTotal,
  wasBlocked,
  runtimeErrorLine,
}: {
  summary: RunScoreSummary;
  episodeTotal: number;
  wasBlocked: boolean;
  runtimeErrorLine: number | null;
}) {
  const headline =
    runtimeErrorLine !== null
      ? MESSAGES.footer.runtimeError(runtimeErrorLine, summary.score, episodeTotal)
      : wasBlocked
        ? MESSAGES.footer.blocked(summary.score, episodeTotal)
        : MESSAGES.footer.clean(summary.score, episodeTotal);

  return (
    <div className="forgiving-score-bar" aria-label={headline}>
      <div className="forgiving-score-row">
        <span className="forgiving-score-label">{headline}</span>
      </div>
      {summary.deductions.length > 0 ? (
        <ul className="forgiving-score-list">
          {summary.deductions.map((item, idx) => (
            <li key={idx} className="forgiving-score-item">
              <span>{item.title}</span>
              <span className="forgiving-score-pts">−{item.points}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
