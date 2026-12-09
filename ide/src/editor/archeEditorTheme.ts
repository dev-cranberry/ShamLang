import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

/**
 * CodeMirror 6 editor theme driven entirely by CSS custom properties from theme.css.
 * Covers syntax colours, cursor, selection, gutter, active line, and inline deviation decorations.
 */
export const archeBaseTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--color-bg)',
    color: 'var(--color-text-primary)',
    fontFamily: 'var(--font-mono)',
    fontSize: 'var(--font-size-editor)',
    lineHeight: 'var(--line-height-editor)',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'var(--font-mono)',
    lineHeight: 'var(--line-height-editor)',
    paddingBlock: 'var(--space-4)',
    paddingInlineEnd: 'var(--space-4)',
    scrollbarColor: 'var(--scrollbar-thumb) var(--scrollbar-track)',
  },
  '.cm-content': {
    caretColor: 'var(--editor-cursor)',
    paddingBlock: '0',
    paddingInlineStart: 'var(--space-1)',
    minHeight: '100%',
  },
  '.cm-line': {
    paddingInline: 'var(--space-1)',
  },
  '@keyframes cm-cursor-breathe': {
    '0%, 100%': { opacity: '1' },
    '50%': { opacity: '0.15' },
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeft: 'none',
    width: '0.62em',
    backgroundColor: 'var(--editor-cursor)',
    opacity: '0.7',
    animation: 'cm-cursor-breathe 1.8s ease-in-out infinite !important',
  },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--editor-selection)',
  },
  '.cm-activeLine': {
    backgroundColor: 'var(--editor-active-line)',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--editor-gutter-bg)',
    color: 'var(--editor-gutter-fg)',
    borderRight: 'none',
    paddingInlineStart: 'var(--space-3)',
    paddingInlineEnd: 'var(--space-1)',
    fontFamily: 'var(--font-mono)',
    fontSize: 'var(--font-size-gutter)',
    userSelect: 'none',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    minWidth: '1.6em',
    paddingInline: '0 var(--space-1)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    lineHeight: 'calc(var(--font-size-editor) * var(--line-height-editor))',
    color: 'var(--editor-gutter-fg)',
    fontWeight: '700',
    transition: 'font-size 100ms cubic-bezier(0.2, 0, 0, 1), line-height 100ms cubic-bezier(0.2, 0, 0, 1)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--color-text-primary)',
  },
  '.cm-deviation-gutter': {
    width: '1.15rem',
  },
  '.cm-deviation-gutter .cm-gutterElement': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  '.cm-deviation-marker': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '18px',
    height: '18px',
    padding: '0',
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    borderRadius: '999px',
  },
  '.cm-deviation-marker::before': {
    content: '""',
    display: 'block',
    width: '8px',
    height: '8px',
    borderRadius: '999px',
    backgroundColor: 'var(--color-accent)',
    transition: 'transform 120ms ease',
  },
  '.cm-deviation-marker:hover::before': {
    transform: 'scale(1.25)',
  },
  '.cm-deviation-marker:focus-visible': {
    outline: '2px solid var(--color-focus-ring)',
    outlineOffset: '1px',
  },
  '.cm-deviation-underline': {
    textDecoration: 'underline dotted var(--color-accent) 2px',
    textUnderlineOffset: '4px',
    cursor: 'pointer',
    borderRadius: '2px',
    transition: 'background-color 120ms ease',
  },
  '.cm-deviation-underline:hover': {
    backgroundColor: 'var(--color-accent-subtle)',
  },
  '&.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--editor-selection)',
    outline: 'none',
  },
  '.cm-variable-match': {
    backgroundColor: 'rgba(66, 135, 245, 0.16)',
    borderRadius: '2px',
  },
  '.cm-error-line': {
    backgroundColor: 'rgba(217, 68, 68, 0.14)',
    boxShadow: 'inset 3px 0 0 var(--color-danger)',
  },
  '.cm-step-line': {
    backgroundColor: 'var(--editor-selection)',
  },
  '.cm-step-gutter': {
    width: '1rem',
  },
  '.cm-step-gutter .cm-gutterElement': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  '.cm-step-arrow': {
    color: 'var(--color-accent)',
    fontSize: '0.72em',
    lineHeight: '1',
  },
  '.cm-panels': {
    backgroundColor: 'var(--color-surface)',
    color: 'var(--color-text-on-surface)',
    borderTop: 'var(--border-width) solid var(--color-border)',
    fontFamily: 'var(--font-ui)',
    fontSize: 'var(--font-size-ui-sm)',
  },
  '.cm-search': {
    padding: 'var(--space-2) var(--space-3)',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 'var(--space-2)',
  },
  '.cm-search input, .cm-search button': {
    fontFamily: 'var(--font-ui)',
    fontSize: 'var(--font-size-ui-sm)',
    borderRadius: 'var(--radius-control)',
  },
  '.cm-search input': {
    backgroundColor: 'var(--color-bg)',
    color: 'var(--color-text-primary)',
    border: 'var(--border-width) solid var(--color-border-strong)',
    padding: '2px 6px',
  },
  '.cm-search button': {
    backgroundColor: 'var(--color-button-bg)',
    color: 'var(--color-button-text)',
    border: 'none',
    padding: '3px 8px',
    cursor: 'pointer',
  },
});

export const archeHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword], color: 'var(--syntax-keyword)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--syntax-string)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--syntax-number)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--syntax-function)' },
  { tag: [t.variableName, t.propertyName, t.definition(t.variableName)], color: 'var(--syntax-variable)' },
  { tag: [t.operator, t.punctuation, t.paren, t.brace, t.bracket], color: 'var(--syntax-operator)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syntax-comment)', fontStyle: 'italic' },
]);

export const archeEditorTheme: Extension = [
  archeBaseTheme,
  syntaxHighlighting(archeHighlightStyle),
];
