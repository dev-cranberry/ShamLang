import { RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  gutter,
} from '@codemirror/view';
import type { AnalysisDeviation } from '../workers/protocol';

export const setDeviationsEffect = StateEffect.define<AnalysisDeviation[]>();
export const setErrorLineEffect = StateEffect.define<number | null>();
export const setStepLineEffect = StateEffect.define<number | null>();

class StepArrowMarker extends GutterMarker {
  toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'cm-step-arrow';
    el.textContent = '▶';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
}

const stepArrowInstance = new StepArrowMarker();

export const stepLineField = StateField.define<{ line: number | null; decorations: DecorationSet }>({
  create() {
    return { line: null, decorations: Decoration.none };
  },
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setStepLineEffect)) {
        const lineNo = effect.value;
        if (lineNo === null || lineNo < 1 || lineNo > tr.state.doc.lines) {
          return { line: null, decorations: Decoration.none };
        }
        const line = tr.state.doc.line(lineNo);
        return {
          line: lineNo,
          decorations: Decoration.set([Decoration.line({ class: 'cm-step-line' }).range(line.from)]),
        };
      }
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field, (s) => s.decorations),
});

const stepArrowGutter = gutter({
  class: 'cm-step-gutter',
  lineMarker(view, line) {
    const targetLine = view.state.field(stepLineField).line;
    if (targetLine === null) return null;
    const lineNo = view.state.doc.lineAt(line.from).number;
    return lineNo === targetLine ? stepArrowInstance : null;
  },
  lineMarkerChange(update) {
    return update.transactions.some((tr) =>
      tr.effects.some((effect) => effect.is(setStepLineEffect)),
    );
  },
});

export const errorLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setErrorLineEffect)) {
        const lineNo = effect.value;
        if (lineNo === null || lineNo < 1 || lineNo > tr.state.doc.lines) {
          return Decoration.none;
        }
        const line = tr.state.doc.line(lineNo);
        return Decoration.set([
          Decoration.line({ class: 'cm-error-line' }).range(line.from),
        ]);
      }
    }
    if (tr.docChanged && value !== Decoration.none) {
      return Decoration.none;
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

interface DeviationState {
  items: AnalysisDeviation[];
  decorations: DecorationSet;
}

class DeviationDotMarker extends GutterMarker {
  readonly deviation: AnalysisDeviation;
  private readonly onSelect: (deviation: AnalysisDeviation) => void;

  constructor(deviation: AnalysisDeviation, onSelect: (deviation: AnalysisDeviation) => void) {
    super();
    this.deviation = deviation;
    this.onSelect = onSelect;
  }

  toDOM(): HTMLElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cm-deviation-marker';
    btn.setAttribute(
      'aria-label',
      `Inspect note on line ${this.deviation.line}: ${this.deviation.typed} understood as ${this.deviation.understood}`,
    );
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.onSelect(this.deviation);
    });
    return btn;
  }

  eq(other: GutterMarker): boolean {
    return (
      other instanceof DeviationDotMarker &&
      other.deviation.id === this.deviation.id &&
      other.deviation.line === this.deviation.line
    );
  }
}

export const deviationsStateField = StateField.define<DeviationState>({
  create() {
    return { items: [], decorations: Decoration.none };
  },
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setDeviationsEffect)) {
        const items = effect.value;
        const builder = new RangeSetBuilder<Decoration>();
        const sorted = [...items].sort((a, b) => a.from - b.from);
        const docLen = tr.state.doc.length;

        for (const item of sorted) {
          const from = Math.max(0, Math.min(item.from, docLen));
          const to = Math.max(from, Math.min(item.to, docLen));
          if (to > from) {
            builder.add(
              from,
              to,
              Decoration.mark({
                class: 'cm-deviation-underline',
                attributes: {
                  'data-deviation-id': item.id,
                  title: `Understood as "${item.understood}" — click to inspect`,
                },
              }),
            );
          }
        }

        return { items, decorations: builder.finish() };
      }
    }

    if (tr.docChanged && value.items.length > 0) {
      return {
        items: value.items,
        decorations: value.decorations.map(tr.changes),
      };
    }

    return value;
  },
  provide: (field) => EditorView.decorations.from(field, (state) => state.decorations),
});

/**
 * Creates the inline underline + margin marker extensions wired to tolerated deviations.
 */
export function createDeviationExtension(
  onSelectDeviation: (deviation: AnalysisDeviation) => void,
): Extension {
  const deviationGutter = gutter({
    class: 'cm-deviation-gutter',
    lineMarker(view, line) {
      const items = view.state.field(deviationsStateField).items;
      const lineNo = view.state.doc.lineAt(line.from).number;
      const match = items.find((item) => item.line === lineNo);
      return match ? new DeviationDotMarker(match, onSelectDeviation) : null;
    },
    lineMarkerChange(update) {
      return update.transactions.some((tr) =>
        tr.effects.some((effect) => effect.is(setDeviationsEffect)),
      );
    },
  });

  const underlineClickHandler = EditorView.domEventHandlers({
    mousedown(event, view) {
      const target = event.target as HTMLElement | null;
      const marked = target?.closest<HTMLElement>('[data-deviation-id]');
      if (!marked) return false;
      const devId = marked.dataset.deviationId;
      const match = view.state.field(deviationsStateField).items.find((d) => d.id === devId);
      if (match) {
        onSelectDeviation(match);
      }
      return false;
    },
  });

  return [
    deviationsStateField,
    errorLineField,
    stepLineField,
    stepArrowGutter,
    deviationGutter,
    underlineClickHandler,
  ];
}
