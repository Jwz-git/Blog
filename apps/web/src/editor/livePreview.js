/**
 * 实时预览（类似 Obsidian 的 Live Preview）：
 * 光标所在的语法保持 Markdown 原文，方便修改；其余部分隐藏标记，直接显示渲染效果。
 *
 * - 行内：粗体、斜体、删除线、行内代码、链接只在光标碰到时显示标记；
 * - 标题、引用、分隔线按行判断，光标在这一行才显示 #、>、---；
 * - 图片、公式、表格、任务复选框换成渲染后的内容，点一下即可回到原文；
 * - 行首四个空格显示为两个字宽的首行缩进，与文章页一致。
 *
 * 表格和公式块会整块替换多行内容，CodeMirror 要求这类装饰由 StateField 直接提供，
 * 所以这里统一用一个 StateField 计算全部装饰。文章篇幅不大，每次编辑都整篇重算即可。
 */
import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { isMathReady, loadMath, needsMath, renderMarkdown } from '../utils/markdown.js'
import { assetUrl } from '../utils/assets.js'

/* ---------- 外部数据 ---------- */

/** 写作台里的本地图片（blob 地址）变化时，通过这个 effect 更新解析函数。 */
export const setImageResolver = StateEffect.define()
/** 公式组件加载完成等情况下，要求重新计算装饰。 */
const refresh = StateEffect.define()

const imageResolver = StateField.define({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(setImageResolver)) value = effect.value
    return value
  }
})

let katex = null
let mathLoading = null
const waitingViews = new WeakSet()

/** 第一次遇到公式时加载 KaTeX，加载完成后让等待中的编辑器重新渲染一次公式和表格。 */
function requestMath(view) {
  if (waitingViews.has(view)) return
  waitingViews.add(view)
  mathLoading ||= Promise.all([import('katex'), loadMath()]).then(([module]) => {
    katex = module.default ?? module
  })
  mathLoading
    .then(() => {
      if (view.dom.isConnected) view.dispatch({ effects: refresh.of(null) })
    })
    .catch(error => console.warn('公式渲染组件加载失败', error))
    .finally(() => waitingViews.delete(view))
}

const mathReady = () => Boolean(katex) && isMathReady()

function imageSource(src, resolve) {
  if (!src) return ''
  const local = resolve?.(src)
  if (local) return local
  return /^\/(?!\/)/.test(src) ? assetUrl(src) : src
}

/* ---------- 小部件 ---------- */

class ImageWidget extends WidgetType {
  constructor(src, alt) {
    super()
    this.src = src
    this.alt = alt
  }

  eq(other) {
    return other.src === this.src && other.alt === this.alt
  }

  toDOM(view) {
    const wrap = document.createElement('span')
    wrap.className = 'cm-lp-image'
    const image = document.createElement('img')
    image.src = this.src
    image.alt = this.alt
    image.draggable = false
    image.addEventListener('load', () => view.requestMeasure())
    image.addEventListener('error', () => {
      wrap.classList.add('is-broken')
      wrap.dataset.label = `图片加载失败：${this.alt || this.src}`
      view.requestMeasure()
    })
    wrap.append(image)
    return wrap
  }

  get estimatedHeight() {
    return 240
  }

  ignoreEvent() {
    return false
  }
}

class MathWidget extends WidgetType {
  constructor(tex, display, ready) {
    super()
    this.tex = tex
    this.display = display
    this.ready = ready
  }

  eq(other) {
    return other.tex === this.tex && other.display === this.display && other.ready === this.ready
  }

  toDOM(view) {
    const element = document.createElement(this.display ? 'div' : 'span')
    element.className = this.display ? 'cm-lp-math cm-lp-math--display' : 'cm-lp-math'
    if (katex) {
      katex.render(this.tex, element, { throwOnError: false, displayMode: this.display })
    } else {
      element.classList.add('is-pending')
      element.textContent = this.tex
      requestMath(view)
    }
    return element
  }

  ignoreEvent() {
    return false
  }
}

class TableWidget extends WidgetType {
  constructor(source, resolve, ready) {
    super()
    this.source = source
    this.resolve = resolve
    this.ready = ready
  }

  eq(other) {
    return other.source === this.source && other.resolve === this.resolve && other.ready === this.ready
  }

  toDOM(view) {
    const element = document.createElement('div')
    element.className = 'cm-lp-table article-content'
    // 与文章页用同一个渲染器，单元格里的粗体、链接、公式效果完全一致
    element.innerHTML = renderMarkdown(this.source, { resolveImage: this.resolve }).html
    if (needsMath(this.source) && !this.ready) requestMath(view)
    return element
  }

  get estimatedHeight() {
    return this.source.split('\n').length * 42
  }

  ignoreEvent() {
    return false
  }
}

class CheckboxWidget extends WidgetType {
  constructor(checked) {
    super()
    this.checked = checked
  }

  eq(other) {
    return other.checked === this.checked
  }

  toDOM(view) {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'cm-lp-task'
    box.checked = this.checked
    box.setAttribute('aria-label', this.checked ? '已完成，点击改为未完成' : '未完成，点击标记为完成')
    box.addEventListener('mousedown', event => event.preventDefault())
    box.addEventListener('click', event => {
      event.preventDefault()
      const pos = view.posAtDOM(box)
      if (!/^\[[ xX]\]$/.test(view.state.sliceDoc(pos, pos + 3))) return
      view.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: this.checked ? ' ' : 'x' }, userEvent: 'input' })
    })
    return box
  }
}

/** 没有参数的小部件：圆点、首行缩进、代码块语言标签。 */
class SimpleWidget extends WidgetType {
  constructor(className, text = '') {
    super()
    this.className = className
    this.text = text
  }

  eq(other) {
    return other.className === this.className && other.text === this.text
  }

  toDOM() {
    const element = document.createElement('span')
    element.className = this.className
    element.textContent = this.text
    return element
  }

  ignoreEvent() {
    return false
  }
}

/* ---------- 装饰 ---------- */

const hidden = Decoration.replace({})
const bullet = Decoration.replace({ widget: new SimpleWidget('cm-lp-bullet', '•') })
const firstLineIndent = Decoration.replace({ widget: new SimpleWidget('cm-lp-indent') })
const inlineCode = Decoration.mark({ class: 'cm-lp-code' })
const mathSource = Decoration.mark({ class: 'cm-lp-math-source' })
const lineDecorations = new Map()
const lineClass = className => {
  if (!lineDecorations.has(className)) lineDecorations.set(className, Decoration.line({ class: className }))
  return lineDecorations.get(className)
}

const HEADINGS = new Set(['ATXHeading1', 'ATXHeading2', 'ATXHeading3', 'ATXHeading4', 'ATXHeading5', 'ATXHeading6'])
const INDENT = /^(?: {4}| {0,3}\t)/

function buildDecorations(state) {
  const { doc, selection } = state
  const tree = ensureSyntaxTree(state, doc.length, 80) ?? syntaxTree(state)
  const resolve = state.field(imageResolver, false)
  const ranges = []

  const replace = (from, to, decoration) => {
    if (to > from) ranges.push(decoration.range(from, to))
  }
  const point = (pos, decoration) => ranges.push(decoration.range(pos))
  const eachLine = (from, to, callback) => {
    for (let pos = from; pos <= to; ) {
      const line = doc.lineAt(pos)
      callback(line)
      pos = line.to + 1
    }
  }
  /** 选区是否碰到 [from, to]（两端都算）。 */
  const touches = (from, to) => selection.ranges.some(range => range.from <= to && range.to >= from)
  /** 选区是否落在 [from, to] 覆盖的这几行里。 */
  const touchesLines = (from, to) => touches(doc.lineAt(from).from, doc.lineAt(to).to)
  const spaceAfter = pos => (doc.sliceString(pos, pos + 1) === ' ' ? pos + 1 : pos)

  tree.iterate({
    enter(ref) {
      const { name, from, to } = ref
      const node = ref.node

      if (HEADINGS.has(name)) {
        point(doc.lineAt(from).from, lineClass(`cm-lp-heading cm-lp-h${name.slice(-1)}`))
        if (!touchesLines(from, to)) {
          node.getChildren('HeaderMark').forEach((mark, index) => {
            // 开头的 # 连同后面的空格一起隐藏；结尾可选的 # 连同前面的空格一起隐藏
            if (index === 0) replace(mark.from, spaceAfter(mark.to), hidden)
            else replace(doc.sliceString(mark.from - 1, mark.from) === ' ' ? mark.from - 1 : mark.from, mark.to, hidden)
          })
        }
        return
      }

      switch (name) {
        case 'SetextHeading1':
        case 'SetextHeading2': {
          const mark = node.getChild('HeaderMark')
          eachLine(from, mark ? mark.from - 1 : to, line => point(line.from, lineClass(`cm-lp-heading cm-lp-h${name.slice(-1)}`)))
          if (mark) point(doc.lineAt(mark.from).from, lineClass('cm-lp-setext-mark'))
          return
        }

        case 'Emphasis':
        case 'StrongEmphasis':
        case 'Strikethrough':
          if (!touches(from, to)) {
            const markName = name === 'Strikethrough' ? 'StrikethroughMark' : 'EmphasisMark'
            for (const mark of node.getChildren(markName)) replace(mark.from, mark.to, hidden)
          }
          return

        case 'InlineCode': {
          const marks = node.getChildren('CodeMark')
          if (marks.length >= 2 && !touches(from, to)) {
            const open = marks[0]
            const close = marks.at(-1)
            replace(open.from, open.to, hidden)
            replace(close.from, close.to, hidden)
            replace(open.to, close.from, inlineCode)
          } else {
            replace(from, to, inlineCode)
          }
          return false
        }

        case 'Escape':
          if (!touches(from, to)) replace(from, from + 1, hidden)
          return

        case 'Link': {
          const marks = node.getChildren('LinkMark')
          if (marks.length < 2 || touches(from, to)) return
          const textFrom = marks[0].to
          const textTo = marks[1].from
          if (textTo <= textFrom) return
          const url = node.getChild('URL')
          const href = url ? doc.sliceString(url.from, url.to) : ''
          replace(from, textFrom, hidden)
          replace(textTo, to, hidden)
          replace(
            textFrom,
            textTo,
            Decoration.mark({ class: 'cm-lp-link', attributes: href ? { title: `${href}（Ctrl/⌘ + 点击打开）`, 'data-href': href } : {} })
          )
          return
        }

        case 'Image': {
          const marks = node.getChildren('LinkMark')
          const url = node.getChild('URL')
          const src = imageSource(url ? doc.sliceString(url.from, url.to) : '', resolve)
          if (!src) return false
          const alt = marks.length >= 2 ? doc.sliceString(marks[0].to, marks[1].from) : ''
          const widget = new ImageWidget(src, alt)
          // 光标在图片语法里时显示原文，图片保留在下方，避免高度突然变化
          if (touches(from, to)) point(to, Decoration.widget({ widget, side: 1 }))
          else replace(from, to, Decoration.replace({ widget }))
          return false
        }

        case 'Blockquote':
          eachLine(from, to, line => point(line.from, lineClass('cm-lp-quote')))
          return

        case 'QuoteMark': {
          const line = doc.lineAt(from)
          if (!touches(line.from, line.to)) replace(from, spaceAfter(to), hidden)
          return
        }

        case 'ListMark': {
          const item = node.parent
          if (item?.parent?.name !== 'BulletList') return
          const marker = item.getChild('Task')?.getChild('TaskMarker')
          if (marker) {
            // 任务列表只显示复选框，不再显示圆点
            if (!touches(from, marker.to)) replace(from, marker.from, hidden)
          } else if (!touches(from, to + 1)) {
            replace(from, to, bullet)
          }
          return
        }

        case 'TaskMarker': {
          const listMark = node.parent?.parent?.getChild('ListMark')
          if (touches(listMark ? listMark.from : from, to)) return
          const checked = /x/i.test(doc.sliceString(from + 1, from + 2))
          replace(from, to, Decoration.replace({ widget: new CheckboxWidget(checked) }))
          return
        }

        case 'HorizontalRule': {
          const line = doc.lineAt(from)
          if (!touches(line.from, line.to)) {
            point(line.from, lineClass('cm-lp-hr'))
            replace(from, to, hidden)
          }
          return false
        }

        case 'FencedCode': {
          const first = doc.lineAt(from)
          const last = doc.lineAt(to)
          eachLine(first.from, last.to, line => {
            let className = 'cm-lp-codeblock'
            if (line.number === first.number) className += ' cm-lp-codeblock-first'
            if (line.number === last.number) className += ' cm-lp-codeblock-last'
            point(line.from, lineClass(className))
          })
          if (!touches(first.from, last.to)) {
            // 开头的 ```lang 换成语言标签，结尾的 ``` 隐藏
            const marks = node.getChildren('CodeMark')
            const info = node.getChild('CodeInfo')
            const label = info ? doc.sliceString(info.from, info.to) : 'code'
            if (marks[0]) replace(marks[0].from, first.to, Decoration.replace({ widget: new SimpleWidget('cm-lp-code-label', label) }))
            const close = marks.length > 1 ? marks.at(-1) : null
            if (close && close.from > first.to) replace(close.from, close.to, hidden)
          }
          return false
        }

        case 'Table': {
          const first = doc.lineAt(from)
          const last = doc.lineAt(to)
          if (touches(first.from, last.to)) {
            eachLine(first.from, last.to, line => point(line.from, lineClass('cm-lp-table-source')))
          } else {
            const widget = new TableWidget(doc.sliceString(first.from, last.to), resolve, mathReady())
            replace(first.from, last.to, Decoration.replace({ widget, block: true }))
          }
          return false
        }

        case 'BlockMath': {
          const first = doc.lineAt(from)
          const last = doc.lineAt(to)
          if (touches(first.from, last.to)) {
            eachLine(first.from, last.to, line => point(line.from, lineClass('cm-lp-math-lines')))
          } else {
            const marks = node.getChildren('MathMark')
            const texFrom = marks[0]?.to ?? from
            const texTo = marks.length > 1 ? marks.at(-1).from : to
            const widget = new MathWidget(doc.sliceString(texFrom, texTo).trim(), true, mathReady())
            replace(first.from, last.to, Decoration.replace({ widget, block: true }))
          }
          return false
        }

        case 'InlineMath': {
          const length = doc.sliceString(from, from + 2) === '$$' ? 2 : 1
          if (touches(from, to)) replace(from, to, mathSource)
          else replace(from, to, Decoration.replace({ widget: new MathWidget(doc.sliceString(from + length, to - length), length === 2, mathReady()) }))
          return false
        }

        case 'Paragraph': {
          // 顶层段落里以四个空格（或 Tab）开头的行：显示为首行缩进，并像文章页一样另起一段
          if (node.parent?.name !== 'Document') return
          const first = doc.lineAt(from)
          eachLine(first.from, to, line => {
            const match = INDENT.exec(line.text)
            if (!match) return
            if (line.number !== first.number) point(line.from, lineClass('cm-lp-paragraph-start'))
            const end = line.from + match[0].length
            const editing = selection.ranges.some(range => range.empty && range.from > line.from && range.from < end)
            if (!editing) replace(line.from, end, firstLineIndent)
          })
          return
        }

        default:
      }
    }
  })

  return Decoration.set(ranges, true)
}

const livePreviewField = StateField.define({
  create: buildDecorations,
  update(decorations, transaction) {
    const changed =
      transaction.docChanged ||
      transaction.selection ||
      transaction.effects.some(effect => effect.is(refresh) || effect.is(setImageResolver)) ||
      syntaxTree(transaction.state) !== syntaxTree(transaction.startState)
    return changed ? buildDecorations(transaction.state) : decorations
  },
  provide: field => EditorView.decorations.from(field)
})

const siteHref = href => (/^\/(?!\/)/.test(href) ? assetUrl(href) : href)

/** Ctrl / ⌘ + 点击链接：在新标签页打开。普通点击只移动光标，方便修改链接文字。 */
const openLinks = EditorView.domEventHandlers({
  mousedown(event) {
    if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return false
    const href = event.target instanceof Element ? event.target.closest('[data-href]')?.dataset.href : ''
    if (!href) return false
    event.preventDefault()
    window.open(siteHref(href), '_blank', 'noopener')
    return true
  }
})

/** 实时预览扩展。resolveImage 把 /image/xxx 换成写作台本地图片的地址。 */
export const livePreview = resolveImage => [imageResolver.init(() => resolveImage), livePreviewField, openLinks]
