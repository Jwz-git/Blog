/**
 * 写作台的格式命令：工具栏按钮和快捷键共用。
 * 所有修改都通过 CodeMirror 事务完成，可以用 Ctrl+Z 撤销。
 */
import { EditorSelection } from '@codemirror/state'
import { redo, undo } from '@codemirror/commands'

const dispatch = (view, spec) => {
  view.dispatch({ scrollIntoView: true, userEvent: 'input.format', ...spec })
  view.focus()
  return true
}

/** 用 before/after 包住每个选区；已经包住时取消（再按一次即可去掉格式）。 */
export function toggleWrap(view, before, after = before, placeholder = '') {
  const { state } = view
  const spec = state.changeByRange(range => {
    const outside = state.sliceDoc(range.from - before.length, range.from) === before && state.sliceDoc(range.to, range.to + after.length) === after
    // 「*」不要误认「**」里的一半
    const partOfLonger = before === '*' && state.sliceDoc(range.from - 2, range.from) === '**' && state.sliceDoc(range.from - 3, range.from) !== '***'
    if (outside && !partOfLonger) {
      return {
        changes: [
          { from: range.from - before.length, to: range.from },
          { from: range.to, to: range.to + after.length }
        ],
        range: EditorSelection.range(range.from - before.length, range.to - before.length)
      }
    }
    const selected = state.sliceDoc(range.from, range.to)
    if (selected.length >= before.length + after.length && selected.startsWith(before) && selected.endsWith(after)) {
      const inner = selected.slice(before.length, selected.length - after.length)
      return { changes: { from: range.from, to: range.to, insert: inner }, range: EditorSelection.range(range.from, range.from + inner.length) }
    }
    const content = selected || placeholder
    return {
      changes: { from: range.from, to: range.to, insert: before + content + after },
      range: EditorSelection.range(range.from + before.length, range.from + before.length + content.length)
    }
  })
  return dispatch(view, spec)
}

/** 链接：选中文字时把文字变成链接并选中地址，方便直接粘贴；没有选中时插入示例。 */
export function insertLink(view) {
  const { state } = view
  const spec = state.changeByRange(range => {
    const text = state.sliceDoc(range.from, range.to) || '链接文字'
    const insert = `[${text}](https://)`
    const urlFrom = range.from + text.length + 3
    return {
      changes: { from: range.from, to: range.to, insert },
      range: range.empty ? EditorSelection.range(range.from + 1, range.from + 1 + text.length) : EditorSelection.range(urlFrom, urlFrom + 8)
    }
  })
  return dispatch(view, spec)
}

const LINE_MARKUP = /^(\s*)(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )?/
const FIRST_LINE_INDENT = /^(?: {4}| {0,3}\t)/
const LINE_KINDS = {
  h2: { prefix: '## ', test: markup => markup === '## ', block: true },
  h3: { prefix: '### ', test: markup => markup === '### ', block: true },
  quote: { prefix: '> ', test: markup => markup === '> ', block: true },
  bullet: { prefix: '- ', test: markup => /^[-*+] $/.test(markup) },
  task: { prefix: '- [ ] ', test: markup => /^[-*+] \[[ xX]\] $/.test(markup) },
  ordered: { prefix: index => `${index + 1}. `, test: markup => /^\d+[.)] $/.test(markup) }
}

/** 选区覆盖的每一行（不重复）。 */
function selectedLines(state) {
  const lines = new Map()
  for (const range of state.selection.ranges) {
    for (let pos = range.from; ; ) {
      const line = state.doc.lineAt(pos)
      lines.set(line.number, line)
      if (line.to >= range.to) break
      pos = line.to + 1
    }
  }
  return [...lines.values()]
}

/**
 * 给选中的行加上标题、引用、列表等前缀；所有行都已经是这种格式时去掉。
 * 已有其他前缀的行会被替换，例如二级标题改成三级标题、无序列表改成任务列表。
 */
export function toggleLinePrefix(view, kind) {
  const config = LINE_KINDS[kind]
  const lines = selectedLines(view.state)
  const parsed = lines.map(line => ({ line, match: LINE_MARKUP.exec(line.text) }))
  const remove = parsed.every(({ match }) => config.test(match[2] || ''))
  const changes = parsed.map(({ line, match }, index) => {
    // 四个空格在正文里表示首行缩进，留着会让标题、引用和列表都失效，所以去掉；
    // 已经是列表的行（例如嵌套列表）保留缩进，只替换列表符号
    const keepIndent = !config.block && (Boolean(match[2]) || !FIRST_LINE_INDENT.test(match[1]))
    const from = line.from + (keepIndent ? match[1].length : 0)
    const to = line.from + match[1].length + (match[2] || '').length
    const prefix = typeof config.prefix === 'function' ? config.prefix(index) : config.prefix
    return { from, to, insert: remove ? '' : prefix }
  })
  return dispatch(view, { changes })
}

/** 插入独立成段的内容（代码块、表格、分隔线），前后自动补空行。select 是插入文本里需要选中的部分。 */
export function insertBlock(view, text, select = null) {
  const { state } = view
  const range = state.selection.main
  const before = state.sliceDoc(Math.max(0, range.from - 2), range.from)
  const after = state.sliceDoc(range.to, range.to + 2)
  const lead = range.from === 0 || before === '\n\n' ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const trail = after === '\n\n' ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  const start = range.from + lead.length
  const selection = select ? EditorSelection.range(start + select[0], start + select[1]) : EditorSelection.cursor(start + text.length)
  return dispatch(view, { changes: { from: range.from, to: range.to, insert: lead + text + trail }, selection })
}

export function insertCodeBlock(view) {
  const { state } = view
  const range = state.selection.main
  const selected = state.sliceDoc(range.from, range.to)
  const text = `\`\`\`\n${selected}\n\`\`\``
  return insertBlock(view, text, [4, 4 + selected.length])
}

export const insertTable = view => insertBlock(view, '| 列一 | 列二 |\n| --- | --- |\n| 内容 | 内容 |', [2, 4])
export const insertRule = view => insertBlock(view, '---')

/** 在光标处插入一段 Markdown（例如图片引用），单独占一行。 */
export function insertLines(view, text) {
  const { state } = view
  const range = state.selection.main
  const line = state.doc.lineAt(range.from)
  const lead = range.from === line.from ? '' : '\n'
  const insert = `${lead}${text}\n`
  return dispatch(view, { changes: { from: range.from, to: range.to, insert }, selection: EditorSelection.cursor(range.from + insert.length) })
}

/** 工具栏与快捷键使用的命令表。 */
export const formatCommands = {
  h2: view => toggleLinePrefix(view, 'h2'),
  h3: view => toggleLinePrefix(view, 'h3'),
  bold: view => toggleWrap(view, '**', '**', '粗体'),
  italic: view => toggleWrap(view, '*', '*', '斜体'),
  strike: view => toggleWrap(view, '~~', '~~', '删除线'),
  code: view => toggleWrap(view, '`', '`', 'code'),
  quote: view => toggleLinePrefix(view, 'quote'),
  bullet: view => toggleLinePrefix(view, 'bullet'),
  ordered: view => toggleLinePrefix(view, 'ordered'),
  task: view => toggleLinePrefix(view, 'task'),
  link: insertLink,
  codeBlock: insertCodeBlock,
  table: insertTable,
  rule: insertRule,
  undo: view => (undo(view), view.focus(), true),
  redo: view => (redo(view), view.focus(), true)
}

export const formattingKeymap = [
  { key: 'Mod-b', run: formatCommands.bold },
  { key: 'Mod-i', run: formatCommands.italic },
  { key: 'Mod-k', run: formatCommands.link },
  { key: 'Mod-Shift-x', run: formatCommands.strike },
  { key: 'Mod-`', run: formatCommands.code }
]
