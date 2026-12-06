import { describe, expect, it } from 'vitest'
import { EditorSelection, EditorState } from '@codemirror/state'
import { commonmarkLanguage, markdown } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { blogMarkdown } from '../apps/web/src/editor/syntax.js'
import { insertLink, toggleLinePrefix, toggleWrap } from '../apps/web/src/editor/commands.js'

const languageSupport = markdown({ base: commonmarkLanguage, extensions: blogMarkdown })

/** 解析 Markdown，返回出现过的节点名和它们对应的原文。 */
function parse(source) {
  const state = EditorState.create({ doc: source, extensions: [languageSupport] })
  const nodes = []
  ensureSyntaxTree(state, source.length, 5000).iterate({
    enter: node => {
      nodes.push({ name: node.name, text: source.slice(node.from, node.to) })
    }
  })
  return nodes
}
const names = source => parse(source).map(node => node.name)
const textsOf = (source, name) =>
  parse(source)
    .filter(node => node.name === name)
    .map(node => node.text)

/** 不依赖 DOM 的最小 EditorView：命令只用到 state、dispatch 和 focus。 */
function fakeView(doc, anchor = 0, head = anchor) {
  return {
    state: EditorState.create({ doc, selection: EditorSelection.single(anchor, head) }),
    dispatch(spec) {
      this.state = this.state.update(spec).state
    },
    focus() {}
  }
}
const selected = view => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)

describe('editor syntax matches the article renderer', () => {
  it('treats four leading spaces as a first-line indent, not code', () => {
    expect(names('    缩进的段落\n')).toContain('Paragraph')
    expect(names('    缩进的段落\n')).not.toContain('CodeBlock')
    expect(names('```js\nconst a = 1\n```')).toContain('FencedCode')
  })

  it('accepts strikethrough next to Chinese punctuation', () => {
    expect(textsOf('二选一~~（Cpp另说）~~。', 'Strikethrough')).toEqual(['~~（Cpp另说）~~'])
    expect(textsOf('~~**粗体**~~', 'StrongEmphasis')).toEqual(['**粗体**'])
  })

  it('finds inline and block formulas with the same rules as KaTeX', () => {
    expect(textsOf('质能方程 $E=mc^2$ 很有名', 'InlineMath')).toEqual(['$E=mc^2$'])
    // $ 紧挨着数字时不是公式边界，例如价格
    expect(textsOf('价格是 5$ 和 6$', 'InlineMath')).toEqual([])
    expect(textsOf('转义的 \\$5 不算，$x$ 才是', 'InlineMath')).toEqual(['$x$'])
    expect(textsOf('前文\n\n$$\n\\frac{a}{b}\n$$\n\n后文', 'BlockMath')).toEqual(['$$\n\\frac{a}{b}\n$$'])
    expect(textsOf('$$x^2$$', 'BlockMath')).toEqual(['$$x^2$$'])
  })

  it('keeps tables and task lists from GFM', () => {
    expect(names('| a | b |\n| - | - |\n| 1 | 2 |')).toContain('Table')
    expect(names('- [ ] 待办\n- [x] 完成')).toContain('TaskMarker')
  })
})

describe('editor formatting commands', () => {
  it('wraps the selection and unwraps it on the second run', () => {
    const view = fakeView('一段文字', 2, 4)
    toggleWrap(view, '**')
    expect(view.state.doc.toString()).toBe('一段**文字**')
    expect(selected(view)).toBe('文字')
    toggleWrap(view, '**')
    expect(view.state.doc.toString()).toBe('一段文字')
    expect(selected(view)).toBe('文字')
  })

  it('does not mistake half of a bold marker for italics', () => {
    const view = fakeView('**粗体**', 2, 4)
    toggleWrap(view, '*')
    expect(view.state.doc.toString()).toBe('***粗体***')
  })

  it('inserts a placeholder when nothing is selected', () => {
    const view = fakeView('', 0)
    toggleWrap(view, '`', '`', 'code')
    expect(view.state.doc.toString()).toBe('`code`')
    expect(selected(view)).toBe('code')
  })

  it('turns selected text into a link and selects the address', () => {
    const view = fakeView('看这里', 0, 3)
    insertLink(view)
    expect(view.state.doc.toString()).toBe('[看这里](https://)')
    expect(selected(view)).toBe('https://')
  })

  it('toggles line prefixes and replaces other kinds', () => {
    const view = fakeView('第一行\n第二行', 0, 7)
    toggleLinePrefix(view, 'ordered')
    expect(view.state.doc.toString()).toBe('1. 第一行\n2. 第二行')
    toggleLinePrefix(view, 'bullet')
    expect(view.state.doc.toString()).toBe('- 第一行\n- 第二行')
    toggleLinePrefix(view, 'bullet')
    expect(view.state.doc.toString()).toBe('第一行\n第二行')
  })

  it('drops the first-line indent so headings and lists still work', () => {
    const heading = fakeView('    缩进段落', 6)
    toggleLinePrefix(heading, 'h2')
    expect(heading.state.doc.toString()).toBe('## 缩进段落')
    const list = fakeView('    缩进段落', 6)
    toggleLinePrefix(list, 'bullet')
    expect(list.state.doc.toString()).toBe('- 缩进段落')
    // 嵌套列表保留缩进，只替换列表符号
    const nested = fakeView('- 外层\n    - 内层', 10)
    toggleLinePrefix(nested, 'task')
    expect(nested.state.doc.toString()).toBe('- 外层\n    - [ ] 内层')
  })
})
