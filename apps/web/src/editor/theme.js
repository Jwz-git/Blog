/**
 * 编辑器外观：颜色全部引用站点的 CSS 变量，深浅色主题自动跟随。
 * 实时预览用到的 cm-lp-* 样式写在 styles/editor.css 里。
 */
import { EditorView } from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

const theme = EditorView.theme({
  '&': {
    color: 'var(--text-body)',
    backgroundColor: 'transparent',
    fontSize: 'var(--editor-font-size)'
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--font-sans)',
    lineHeight: '1.85',
    overflow: 'visible'
  },
  '.cm-content': {
    padding: '0 0 40vh',
    caretColor: 'var(--accent)'
  },
  '.cm-line': { padding: '0' },
  '.cm-placeholder': { color: 'var(--text-muted)' },
  '.cm-dropCursor': { borderLeft: '2px solid var(--accent)' }
})

/** Markdown 标记与代码块语法高亮；代码配色与文章页 highlight.css 一致。 */
const highlight = HighlightStyle.define([
  { tag: t.heading, fontWeight: '600', color: 'var(--text-primary)' },
  { tag: t.strong, fontWeight: '600', color: 'var(--text-primary)' },
  { tag: t.emphasis, fontStyle: 'italic', color: 'var(--text-primary)' },
  { tag: t.strikethrough, textDecoration: 'line-through', color: 'var(--text-muted)' },
  { tag: t.link, color: 'var(--accent)' },
  { tag: t.url, color: 'var(--text-muted)' },
  { tag: t.monospace, fontFamily: 'var(--font-mono)' },
  { tag: [t.processingInstruction, t.contentSeparator, t.labelName], color: 'var(--text-muted)' },
  { tag: t.quote, color: 'var(--text-secondary)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--hl-comment)', fontStyle: 'italic' },
  {
    tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword],
    color: 'var(--hl-keyword)'
  },
  { tag: [t.string, t.special(t.string), t.regexp, t.inserted], color: 'var(--hl-string)' },
  { tag: [t.number, t.bool, t.null, t.atom, t.attributeName, t.unit], color: 'var(--hl-number)' },
  { tag: [t.typeName, t.className, t.namespace, t.standard(t.variableName)], color: 'var(--hl-builtin)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName, t.meta], color: 'var(--hl-function)' },
  { tag: [t.propertyName, t.tagName, t.deleted, t.self], color: 'var(--hl-variable)' },
  { tag: [t.operator, t.escape, t.character], color: 'var(--hl-symbol)' },
  { tag: t.invalid, color: 'var(--danger)' }
])

export const editorTheme = [theme, syntaxHighlighting(highlight)]
