import { syntaxTree } from '@codemirror/language';
import { RangeSetBuilder, type EditorState, type Extension } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

const IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

const PYTHON_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await',
  'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except',
  'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
  'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try',
  'while', 'with', 'yield',
]);

const variableMatchMark = Decoration.mark({ class: 'cm-variable-match' });

function isCommentOrString(state: EditorState, pos: number): boolean {
  const node = syntaxTree(state).resolveInner(pos, 1);
  let cur: typeof node | null = node;
  while (cur) {
    const name = cur.type.name;
    if (name.includes('Comment') || name.includes('String')) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function getSelectedIdentifier(state: EditorState): { name: string; from: number; to: number } | null {
  const { main } = state.selection;
  let from = main.from;
  let to = main.to;

  if (main.empty) {
    const word = state.wordAt(main.head);
    if (!word) return null;
    from = word.from;
    to = word.to;
  }

  const name = state.sliceDoc(from, to);
  if (!IDENTIFIER_RE.test(name) || PYTHON_KEYWORDS.has(name)) {
    return null;
  }

  if (isCommentOrString(state, from)) {
    return null;
  }

  return { name, from, to };
}

function buildVariableDecorations(state: EditorState): DecorationSet {
  const target = getSelectedIdentifier(state);
  if (!target) return Decoration.none;

  const docText = state.doc.toString();
  const pattern = new RegExp(`\\b${target.name}\\b`, 'g');
  const builder = new RangeSetBuilder<Decoration>();

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(docText)) !== null) {
    const matchFrom = match.index;
    const matchTo = matchFrom + target.name.length;

    // Skip the currently selected/focused occurrence so only other spots are illuminated.
    if (matchFrom < target.to && matchTo > target.from) {
      continue;
    }

    if (isCommentOrString(state, matchFrom)) {
      continue;
    }

    builder.add(matchFrom, matchTo, variableMatchMark);
  }

  return builder.finish();
}

const variableHighlightPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildVariableDecorations(view.state);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet) {
        this.decorations = buildVariableDecorations(update.state);
      }
    }
  },
  {
    decorations: (v) => v.decorations,
  },
);

/**
 * Illuminates every other occurrence in the file of the currently selected or cursor-focused variable.
 */
export function createVariableHighlightExtension(): Extension {
  return variableHighlightPlugin;
}
