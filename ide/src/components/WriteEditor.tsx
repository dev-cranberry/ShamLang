import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { bracketMatching, indentOnInput, indentUnit } from '@codemirror/language';
import { search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';
import { archeEditorTheme } from '../editor/archeEditorTheme';
import {
  createDeviationExtension,
  setDeviationsEffect,
  setErrorLineEffect,
  setStepLineEffect,
} from '../editor/deviationExtension';
import { createVariableHighlightExtension } from '../editor/variableHighlightExtension';
import type { AnalysisDeviation } from '../workers/protocol';

export interface EditorFeatureToggles {
  lineNumbers: boolean;
  lineWrapping: boolean;
  highlightActiveLine: boolean;
}

interface WriteEditorProps {
  code: string;
  onChange: (nextCode: string) => void;
  deviations: AnalysisDeviation[];
  onSelectDeviation: (deviation: AnalysisDeviation) => void;
  errorLine: number | null;
  stepLine: number | null;
  isStepMode: boolean;
  onRunToLine?: (line: number) => void;
  features: EditorFeatureToggles;
  syntaxExtension?: Extension;
}

/**
 * Minimal CodeMirror 6 editor host for the Write zone.
 * Renders immediately on mount; excludes minimap, autocomplete, and command palettes.
 */
export function WriteEditor({
  code,
  onChange,
  deviations,
  onSelectDeviation,
  errorLine,
  stepLine,
  isStepMode,
  onRunToLine,
  features,
  syntaxExtension,
}: WriteEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; line: number } | null>(null);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const onSelectRef = useRef(onSelectDeviation);
  onSelectRef.current = onSelectDeviation;

  const compartmentsRef = useRef({
    lineNumbers: new Compartment(),
    lineWrapping: new Compartment(),
    activeLine: new Compartment(),
    syntax: new Compartment(),
  });

  // Mount CodeMirror once synchronously so initial render is immediate.
  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const { lineNumbers: lnComp, lineWrapping: wrapComp, activeLine: activeComp, syntax: syntaxComp } =
      compartmentsRef.current;

    const startState = EditorState.create({
      doc: code,
      extensions: [
        history(),
        indentUnit.of('    '),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        search({ top: false }),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        archeEditorTheme,
        createVariableHighlightExtension(),
        createDeviationExtension((dev) => onSelectRef.current(dev)),
        lnComp.of(features.lineNumbers ? lineNumbers() : []),
        wrapComp.of(features.lineWrapping ? EditorView.lineWrapping : []),
        activeComp.of(features.highlightActiveLine ? highlightActiveLine() : []),
        syntaxComp.of(syntaxExtension ?? []),
        EditorView.contentAttributes.of({
          'aria-label': 'Write code editor',
        }),
        EditorView.domEventHandlers({
          focus(_event, view) {
            const doc = view.state.doc.toString();
            if (doc.trim() === "# Type your code here, don't worry about the syntax!") {
              view.dispatch({
                changes: { from: 0, to: doc.length, insert: '' },
              });
            }
          },
        }),
        EditorView.updateListener.of((update) => {
          setCanUndo(undoDepth(update.state) > 0);
          setCanRedo(redoDepth(update.state) > 0);
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state: startState,
      parent: host,
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Initial mount only; dynamic updates flow through Compartment reconfigure & transactions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external document switches (e.g. tab switch) without recreating the editor.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== code) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: code },
      });
    }
  }, [code]);

  // Sync inline underline & gutter marker decorations from latest analysis results.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setDeviationsEffect.of(deviations),
    });
  }, [deviations]);

  // Highlight runtime/syntax error line in the editor.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setErrorLineEffect.of(errorLine),
    });
  }, [errorLine]);

  // Highlight current step line and keep it scrolled into view.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (stepLine !== null && stepLine >= 1 && stepLine <= view.state.doc.lines) {
      const line = view.state.doc.line(stepLine);
      view.dispatch({
        effects: [
          setStepLineEffect.of(stepLine),
          EditorView.scrollIntoView(line.from, { y: 'nearest' }),
        ],
      });
    } else {
      view.dispatch({
        effects: setStepLineEffect.of(null),
      });
    }
  }, [stepLine]);

  // Dismiss Run-to-cursor context menu on outside click or Escape.
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  // Reconfigure toggled editor features cleanly via Compartments.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const { lineNumbers: lnComp, lineWrapping: wrapComp, activeLine: activeComp } =
      compartmentsRef.current;

    view.dispatch({
      effects: [
        lnComp.reconfigure(features.lineNumbers ? lineNumbers() : []),
        wrapComp.reconfigure(features.lineWrapping ? EditorView.lineWrapping : []),
        activeComp.reconfigure(features.highlightActiveLine ? highlightActiveLine() : []),
      ],
    });
  }, [features.lineNumbers, features.lineWrapping, features.highlightActiveLine]);

  // Reconfigure language syntax extension when LanguagePack swaps.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartmentsRef.current.syntax.reconfigure(syntaxExtension ?? []),
    });
  }, [syntaxExtension]);

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!isStepMode || !onRunToLine || !viewRef.current) return;
    const pos = viewRef.current.posAtCoords({ x: event.clientX, y: event.clientY });
    if (pos === null) return;
    event.preventDefault();
    const line = viewRef.current.state.doc.lineAt(pos).number;
    setContextMenu({ x: event.clientX, y: event.clientY, line });
  };

  const handleUndo = () => {
    if (!viewRef.current) return;
    undo(viewRef.current);
    viewRef.current.focus();
  };

  const handleRedo = () => {
    if (!viewRef.current) return;
    redo(viewRef.current);
    viewRef.current.focus();
  };

  const handleCopy = () => {
    if (!viewRef.current) return;
    const text = viewRef.current.state.doc.toString();
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }).catch(() => {});
  };

  const handleDelete = () => {
    if (!viewRef.current) return;
    const docLen = viewRef.current.state.doc.length;
    if (docLen === 0) return;
    viewRef.current.dispatch({
      changes: { from: 0, to: docLen, insert: '' },
    });
    viewRef.current.focus();
  };

  return (
    <div ref={containerRef} className="write-editor-host" onContextMenu={handleContextMenu}>
      <div className="editor-floating-actions" role="toolbar" aria-label="Editor actions">
        <button
          type="button"
          className="run-icon-btn"
          onClick={handleUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <span className="material-symbols-outlined" aria-hidden="true">undo</span>
        </button>
        <button
          type="button"
          className="run-icon-btn"
          onClick={handleRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <span className="material-symbols-outlined" aria-hidden="true">redo</span>
        </button>
        <button
          type="button"
          className={`run-icon-btn copy-btn icon-btn-copy${copied ? ' copied' : ''}`}
          onClick={handleCopy}
          title={copied ? 'Copied!' : 'Copy code'}
          aria-label="Copy code"
        >
          <span className="copy-icon" aria-hidden="true">
            <span className="material-symbols-outlined ic-copy">content_copy</span>
            <span className="material-symbols-outlined ic-check">check</span>
          </span>
        </button>
        <button
          type="button"
          className="run-icon-btn icon-btn-delete"
          onClick={handleDelete}
          title="Clear code"
          aria-label="Clear code"
        >
          <span className="material-symbols-outlined" aria-hidden="true">delete</span>
        </button>
      </div>
      {contextMenu ? (
        <div
          className="editor-context-menu"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="editor-context-item"
            onClick={() => {
              const target = contextMenu.line;
              setContextMenu(null);
              onRunToLine?.(target);
            }}
          >
            Run to line {contextMenu.line}
          </button>
        </div>
      ) : null}
    </div>
  );
}
