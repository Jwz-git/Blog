/**
 * 写作台编辑器使用的 Markdown 语法扩展（@lezer/markdown）。
 * 规则尽量与文章渲染器（utils/markdown.js）保持一致，让编辑时看到的效果和发布后一样：
 *
 * - 行首四个空格是首行缩进，不是缩进代码块；
 * - 「~~删除线~~」只要求成对出现，不受中文标点的定界规则限制；
 * - $行内公式$、$$公式块$$，判定规则与 @vscode/markdown-it-katex 相同；
 * - 表格和任务列表沿用 GFM；不启用自动链接、上下标和 emoji，渲染器也不支持它们。
 */
import { Table, TaskList } from '@lezer/markdown'
import { tags } from '@lezer/highlight'

const TILDE = 126
const DOLLAR = 36
const BACKSLASH = 92

const NoIndentedCode = { remove: ['IndentedCode'] }

const StrikethroughDelim = { resolve: 'Strikethrough', mark: 'StrikethroughMark' }
const isBlank = text => /\s|^$/.test(text)

const CjkStrikethrough = {
  defineNodes: [
    { name: 'Strikethrough', style: { 'Strikethrough/...': tags.strikethrough } },
    { name: 'StrikethroughMark', style: tags.processingInstruction }
  ],
  parseInline: [
    {
      name: 'Strikethrough',
      parse(cx, next, pos) {
        if (next !== TILDE || cx.char(pos + 1) !== TILDE || cx.char(pos + 2) === TILDE) return -1
        const before = cx.slice(pos - 1, pos)
        const after = cx.slice(pos + 2, pos + 3)
        return cx.addDelimiter(StrikethroughDelim, pos, pos + 2, !isBlank(after), !isBlank(before))
      },
      after: 'Emphasis'
    }
  ]
}

const isWordChar = char => /^[\w\d]$/u.test(char)
const isSpace = char => /^\s$/u.test(char)

/** 与 markdown-it-katex 的 isValidInlineDelim 相同：$ 两侧紧挨着英文字母或数字时不算公式边界。 */
function inlineDelim(cx, pos) {
  const prev = cx.slice(pos - 1, pos)
  const next = cx.slice(pos + 1, pos + 2)
  return {
    open: prev !== '$' && prev !== '\\' && (!prev || isSpace(prev) || !isWordChar(prev)),
    close: next !== '$' && (!next || isSpace(next) || !isWordChar(next))
  }
}

/** 从 from 开始找下一个没有被反斜杠转义的 marker。 */
function findClosing(cx, from, marker) {
  const text = cx.slice(from, cx.end)
  for (let index = text.indexOf(marker); index >= 0; index = text.indexOf(marker, index + 1)) {
    let slashes = 0
    while (cx.char(from + index - 1 - slashes) === BACKSLASH) slashes += 1
    if (slashes % 2 === 0) return from + index
  }
  return -1
}

const mathElement = (cx, type, from, to, markLength) =>
  cx.elt(type, from, to, [cx.elt('MathMark', from, from + markLength), cx.elt('MathMark', to - markLength, to)])

const InlineMath = {
  name: 'InlineMath',
  parse(cx, next, pos) {
    if (next !== DOLLAR) return -1
    // 段落中间的 $$…$$：渲染器按独立公式显示
    if (cx.char(pos + 1) === DOLLAR) {
      if (cx.char(pos + 2) === DOLLAR || cx.char(pos - 1) === BACKSLASH) return -1
      const close = findClosing(cx, pos + 2, '$$')
      if (close <= pos + 2) return -1
      return cx.addElement(mathElement(cx, 'InlineMath', pos, close + 2, 2))
    }
    if (!inlineDelim(cx, pos).open) return -1
    const close = findClosing(cx, pos + 1, '$')
    if (close <= pos + 1 || !inlineDelim(cx, close).close) return -1
    return cx.addElement(mathElement(cx, 'InlineMath', pos, close + 1, 1))
  },
  before: 'Emphasis'
}

const startsBlockMath = line => line.next === DOLLAR && line.text.charCodeAt(line.pos + 1) === DOLLAR

const BlockMath = {
  name: 'BlockMath',
  parse(cx, line) {
    if (!startsBlockMath(line)) return false
    const from = cx.lineStart + line.pos
    const rest = line.text.slice(line.pos + 2).trimEnd()
    const closings = [...rest.matchAll(/\$\$/g)]
    // 一行里出现多个 $$，或者 $$ 后面还有别的内容：交给行内规则处理
    if (closings.length > 1 || (closings.length === 1 && closings[0].index !== rest.length - 2)) return false

    let to
    let closed = true
    if (closings.length === 1) {
      to = from + 2 + rest.length
      cx.nextLine()
    } else {
      // 多行公式块：一直到出现 $$ 的那一行；没有闭合时延续到文末（与渲染器一致）
      closed = false
      to = cx.lineStart + line.text.length
      while (cx.nextLine()) {
        const index = line.text.indexOf('$$')
        if (index >= 0) {
          to = cx.lineStart + index + 2
          closed = true
          cx.nextLine()
          break
        }
        to = cx.lineStart + line.text.length
      }
    }
    const marks = [cx.elt('MathMark', from, from + 2)]
    if (closed) marks.push(cx.elt('MathMark', to - 2, to))
    cx.addElement(cx.elt('BlockMath', from, to, marks))
    return true
  },
  endLeaf: (cx, line) => startsBlockMath(line),
  before: 'FencedCode'
}

const MathSyntax = {
  defineNodes: [
    { name: 'InlineMath' },
    { name: 'BlockMath', block: true },
    { name: 'MathMark', style: tags.processingInstruction }
  ],
  parseInline: [InlineMath],
  parseBlock: [BlockMath]
}

export const blogMarkdown = [NoIndentedCode, Table, TaskList, CjkStrikethrough, MathSyntax]
