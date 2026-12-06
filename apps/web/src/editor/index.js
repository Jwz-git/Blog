/**
 * 写作台编辑器：CodeMirror 6 + Markdown 实时预览。
 * 只在写作台用到，随 WritePage 按需加载，不影响读者访问的页面体积。
 */
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView, dropCursor, keymap, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { indentUnit } from '@codemirror/language'
import { commonmarkLanguage, markdown } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { blogMarkdown } from './syntax.js'
import { livePreview, setImageResolver } from './livePreview.js'
import { editorTheme } from './theme.js'
import { formatCommands, formattingKeymap, insertLines } from './commands.js'
import '../styles/editor.css'
import '../styles/prose.css'
import '../styles/highlight.css'

const imagesOf = list => [...(list || [])].filter(file => file.type?.startsWith('image/'))

/**
 * @param {object} options
 * @param {HTMLElement} options.parent
 * @param {string} options.doc
 * @param {(src: string) => string | undefined} [options.resolveImage]
 * @param {(value: string) => void} options.onChange
 * @param {(files: File[]) => void} options.onFiles 粘贴或拖入图片时调用，光标已经移到插入位置
 */
export function createEditor({ parent, doc, resolveImage, onChange, onFiles }) {
  let resolver = resolveImage

  const extensions = [
    markdown({ base: commonmarkLanguage, extensions: blogMarkdown, codeLanguages: languages, completeHTMLTags: false }),
    livePreview(resolver),
    history(),
    dropCursor(),
    EditorView.lineWrapping,
    EditorState.tabSize.of(4),
    // Tab 缩进四个空格：在正文里就是首行缩进，在列表里是下一级
    indentUnit.of('    '),
    placeholder('从这里开始写作。支持 Markdown，可以直接粘贴或拖入图片。'),
    keymap.of([...formattingKeymap, indentWithTab, ...defaultKeymap, ...historyKeymap]),
    editorTheme,
    EditorView.contentAttributes.of({ 'aria-label': '正文', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
    EditorView.updateListener.of(update => {
      if (update.docChanged) onChange(update.state.doc.toString())
    }),
    EditorView.domEventHandlers({
      paste(event) {
        const files = imagesOf(event.clipboardData?.files)
        if (!files.length) return false
        event.preventDefault()
        onFiles(files)
        return true
      },
      drop(event, view) {
        const files = imagesOf(event.dataTransfer?.files)
        if (!files.length) return false
        event.preventDefault()
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
        if (pos != null) view.dispatch({ selection: EditorSelection.cursor(pos) })
        onFiles(files)
        return true
      }
    })
  ]

  // 打开文章时光标放在文末：开头的标题和段落直接显示渲染效果，不会露出 Markdown 标记
  const createState = text => EditorState.create({ doc: text, selection: EditorSelection.cursor(text.length), extensions })
  const view = new EditorView({ parent, state: createState(doc) })
  if (resolver) view.dispatch({ effects: setImageResolver.of(resolver) })

  return {
    view,
    /** 切换到另一篇文章：换掉整个文档，并清空撤销记录。 */
    reset(text) {
      view.setState(createState(text))
      if (resolver) view.dispatch({ effects: setImageResolver.of(resolver) })
    },
    /** 外部修改了正文（例如图片改名）：只替换不同的部分，保留光标和撤销记录。 */
    replace(text) {
      const current = view.state.doc.toString()
      if (current === text) return
      let start = 0
      while (start < current.length && start < text.length && current[start] === text[start]) start += 1
      let endCurrent = current.length
      let endText = text.length
      while (endCurrent > start && endText > start && current[endCurrent - 1] === text[endText - 1]) {
        endCurrent -= 1
        endText -= 1
      }
      view.dispatch({ changes: { from: start, to: endCurrent, insert: text.slice(start, endText) } })
    },
    setResolveImage(fn) {
      resolver = fn
      view.dispatch({ effects: setImageResolver.of(fn) })
    },
    format(name) {
      return formatCommands[name]?.(view) ?? false
    },
    insertLines(text) {
      insertLines(view, text)
    },
    focus() {
      view.focus()
    },
    destroy() {
      view.destroy()
    }
  }
}
