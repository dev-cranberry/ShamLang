import type { CallFrameSnapshot } from '../workers/protocol';

interface VariablesPanelProps {
  isVisible: boolean;
  callStack: CallFrameSnapshot[];
}

/**
 * Variables & call-stack panel shown during step-through mode.
 * Animates in (~150 ms) inside the output side and hides when not stepping.
 */
export function VariablesPanel({ isVisible, callStack }: VariablesPanelProps) {
  return (
    <div className={`variables-panel${isVisible ? ' is-visible' : ''}`} aria-hidden={!isVisible}>
      <div className="variables-header">
        <span className="variables-title">Variables</span>
      </div>
      <div className="variables-body">
        {callStack.length === 0 ? (
          <p className="variables-empty">No variables yet.</p>
        ) : (
          callStack.map((frame, frameIdx) => {
            const showFrameHeading = callStack.length > 1;
            return (
              <div key={`${frame.functionName}-${frameIdx}`} className="variables-frame">
                {showFrameHeading ? (
                  <div className="variables-frame-name">{frame.functionName}</div>
                ) : null}
                {frame.variables.length === 0 ? (
                  <div className="variables-frame-empty">No local variables</div>
                ) : (
                  <ul className="variables-list">
                    {frame.variables.map((v) => (
                      <li
                        key={v.name}
                        className={`variable-row${v.changed ? ' is-changed' : ''}`}
                      >
                        <span className="variable-name">{v.name}</span>
                        <span className="variable-value">{v.value}</span>
                        <span className="variable-type">{v.type}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
