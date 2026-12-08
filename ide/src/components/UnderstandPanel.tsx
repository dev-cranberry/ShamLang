import { useEffect, useRef } from 'react';
import type { AnalysisDeviation } from '../workers/protocol';

interface UnderstandPanelProps {
  deviation: AnalysisDeviation | null;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Understand panel: hidden by default, anchored in the lower-left of the Write zone
 * to mirror the Canva dotted callout without shifting editor layout.
 */
export function UnderstandPanel({ deviation, isOpen, onClose }: UnderstandPanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !deviation) {
    return null;
  }

  return (
    <aside
      className="understand-panel"
      aria-label="Understand"
      role="region"
    >
      <div className="understand-summary-row">
        <p className="understand-headline">
          You typed <code className="understand-token">{deviation.typed}</code>. We read it as{' '}
          <code className="understand-token understand-token-understood">{deviation.understood}</code>.
        </p>
        <div className="understand-meta">
          {deviation.score ? (
            <span className="understand-score" aria-label={`Confidence ${deviation.score}`}>
              {deviation.score}
            </span>
          ) : null}
          <button
            ref={closeBtnRef}
            type="button"
            className="understand-close-btn"
            onClick={onClose}
            aria-label="Close Understand panel"
          >
            ×
          </button>
        </div>
      </div>

      <dl className="understand-details">
        <div className="understand-detail-item">
          <dt>Typed</dt>
          <dd>
            <code>{deviation.typed}</code>
          </dd>
        </div>
        <div className="understand-detail-item">
          <dt>Understood</dt>
          <dd>
            <code>{deviation.understood}</code>
          </dd>
        </div>
        <div className="understand-detail-item understand-detail-explanation">
          <dt>Explanation</dt>
          <dd>{deviation.explanation}</dd>
        </div>
      </dl>
    </aside>
  );
}
