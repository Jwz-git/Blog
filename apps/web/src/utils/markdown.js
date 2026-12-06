/**
 * 文章页与写作页共用的 Markdown 渲染器。
 *
 * - 代码块：highlight.js 高亮，并输出带语言标签和「复制」按钮的外框；只认 ``` 围栏
 * - 首行缩进：行首四个空格（或 Tab）渲染为两个全角空格，不当作缩进代码块
 * - 删除线：兼容中文标点（CommonMark 的定界规则会让「一~~（…）~~。」失效）
 * - 标题：自动生成可分享的锚点 id，并收集目录
 * - 公式：只有正文里出现 $ 时才按需加载 KaTeX
 */
import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cmake from 'highlight.js/lib/languages/cmake'
import cpp from 'highlight.js/lib/languages/cpp'
import css from 'highlight.js/lib/languages/css'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import { assetUrl } from './assets.js'

const languages = { bash, c, cmake, cpp, css, go, java, javascript, json, python, sql, typescript, xml, yaml }
for (const [name, definition] of Object.entries(languages)) hljs.registerLanguage(name, definition)
hljs.registerAliases(['shell', 'console', 'terminal'], { languageName: 'bash' })
hljs.registerAliases(['vue'], { languageName: 'xml' })

/** 没有标注语言的代码块只在这些常见语言里自动识别，避免识别成冷门语言。 */
const AUTO_DETECT = ['bash', 'cmake', 'cpp', 'css', 'go', 'java', 'javascript', 'json', 'python', 'sql', 'typescript', 'xml', 'yaml']

/** 与页面固定元素冲突的锚点 id。 */
const RESERVED_IDS = new Set(['app', 'main', 'site-navigation'])

const escapeHtml = value =>
  String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

const COPY_ICON =
  '<svg class="icon-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
const DONE_ICON =
  '<svg class="icon-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'

function highlightCode(code, lang) {
  if (lang && hljs.getLanguage(lang)) {
    return { html: hljs.highlight(code, { language: lang, ignoreIllegals: true }).value, language: lang }
  }
  if (!lang) {
    const result = hljs.highlightAuto(code, AUTO_DETECT)
    if (result.language) return { html: result.value, language: result.language }
  }
  return { html: escapeHtml(code), language: '' }
}

function renderCodeBlock(code, lang) {
  const { html, language } = highlightCode(code, lang)
  const label = lang || 'code'
  const codeClass = language ? ` class="language-${escapeHtml(language)}"` : ''
  return (
    '<div class="code-block">' +
    `<div class="code-block__bar"><span class="code-block__lang">${escapeHtml(label)}</span>` +
    `<button type="button" class="code-block__copy" data-copy-code aria-label="复制代码">${COPY_ICON}${DONE_ICON}<span>复制</span></button></div>` +
    `<pre class="hljs"><code${codeClass}>${html}</code></pre>` +
    '</div>\n'
  )
}

/** 以 / 开头的站内资源需要加上部署子路径（例如 GitHub Pages 的 /Blog/）。 */
const withBase = href => {
  if (!/^\/(?!\/)/.test(href)) return href
  const base = import.meta.env.BASE_URL
  return base !== '/' && href.startsWith(base) ? href : assetUrl(href)
}

export const slugifyHeading = text =>
  text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{Letter}\p{Number}_-]/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')

/** 「~~删除线~~」：只要求成对出现，不受中文标点前后的定界规则限制。 */
function cjkStrikethrough(md) {
  md.inline.ruler.before('strikethrough', 'cjk_strikethrough', (state, silent) => {
    const { src, pos } = state
    if (src.charCodeAt(pos) !== 0x7e || src.charCodeAt(pos + 1) !== 0x7e || src.charCodeAt(pos + 2) === 0x7e) return false
    const start = pos + 2
    const end = src.indexOf('~~', start)
    if (end <= start || end + 2 > state.posMax) return false
    const inner = src.slice(start, end)
    if (/^\s|\s$|\n/.test(inner)) return false
    if (!silent) {
      const max = state.posMax
      state.push('s_open', 's', 1).markup = '~~'
      state.pos = start
      state.posMax = end
      state.md.inline.tokenize(state)
      state.posMax = max
      state.push('s_close', 's', -1).markup = '~~'
    }
    state.pos = end + 2
    return true
  })
  md.renderer.rules.s_open = () => '<del>'
  md.renderer.rules.s_close = () => '</del>'
}

/** 为标题生成锚点，并把 h1–h4 收集到 env.headings 里作为目录。 */
function headingAnchors(md) {
  md.core.ruler.push('heading_anchors', state => {
    const used = new Set(RESERVED_IDS)
    const headings = []
    state.tokens.forEach((token, index) => {
      if (token.type !== 'heading_open') return
      const inline = state.tokens[index + 1]
      const text = (inline.children || [])
        .filter(child => child.type === 'text' || child.type === 'code_inline')
        .map(child => child.content)
        .join('')
        .trim()
      const base = slugifyHeading(text) || 'section'
      let id = base
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`
      used.add(id)
      token.attrSet('id', id)
      const level = Number(token.tag.slice(1))
      if (level <= 4) headings.push({ id, text, level })
    })
    state.env.headings = headings
  })
}

/** 首行缩进：两个全角空格（U+2003），与手写 &emsp;&emsp; 的效果相同。 */
const FIRST_LINE_INDENT = '  '

const INDENTED_LINE = /^(?: {4}| {0,3}\t)/

/**
 * 行首四个空格（或一个 Tab）表示首行缩进，而不是 CommonMark 的缩进代码块。
 * 缩进的行另起一段：连续几行都缩进时，渲染成几个段落，段落之间有正常的段距；
 * 紧跟在后面、没有缩进的行仍属于这一段（按换行显示）。
 * 只处理顶层段落，列表、引用里的缩进仍按原有含义理解。
 * markdown-it 会去掉段落每行开头的空白，所以按源码逐行判断，再补上全角空格。
 */
function firstLineIndent(md) {
  md.core.ruler.after('block', 'first_line_indent', state => {
    const lines = state.src.split('\n')
    const tokens = state.tokens
    const output = []
    for (let i = 0; i < tokens.length; i++) {
      const [open, inline, close] = [tokens[i], tokens[i + 1], tokens[i + 2]]
      const isParagraph =
        open.type === 'paragraph_open' && open.level === 0 && open.map && inline?.type === 'inline' && close?.type === 'paragraph_close'
      if (!isParagraph) {
        output.push(open)
        continue
      }
      const [start] = open.map
      const groups = []
      inline.content.split('\n').forEach((text, offset) => {
        const indented = INDENTED_LINE.test(lines[start + offset] || '')
        if (indented || !groups.length) groups.push({ from: start + offset, lines: [] })
        groups.at(-1).lines.push(indented ? FIRST_LINE_INDENT + text.trimStart() : text)
      })
      for (const group of groups) {
        const map = [group.from, group.from + group.lines.length]
        const paragraphOpen = Object.assign(new state.Token('paragraph_open', 'p', 1), { map, block: true })
        const content = Object.assign(new state.Token('inline', '', 0), { map, level: 1, content: group.lines.join('\n'), children: [] })
        const paragraphClose = Object.assign(new state.Token('paragraph_close', 'p', -1), { block: true })
        output.push(paragraphOpen, content, paragraphClose)
      }
      i += 2
    }
    state.tokens = output
  })
}

/** 「- [ ] 待办」「- [x] 已完成」渲染为只读复选框。 */
function taskLists(md) {
  md.core.ruler.after('inline', 'task_lists', state => {
    const tokens = state.tokens
    for (let i = 2; i < tokens.length; i++) {
      const inline = tokens[i]
      if (inline.type !== 'inline' || tokens[i - 1].type !== 'paragraph_open' || tokens[i - 2].type !== 'list_item_open') {
        continue
      }
      const first = inline.children?.[0]
      const match = first?.type === 'text' && /^\[([ xX])\]\s+/.exec(first.content)
      if (!match) continue
      first.content = first.content.slice(match[0].length)
      const checkbox = new state.Token('html_inline', '', 0)
      checkbox.content = `<input type="checkbox" disabled${match[1] === ' ' ? '' : ' checked'}> `
      inline.children.unshift(checkbox)
      tokens[i - 2].attrJoin('class', 'task-list-item')
    }
  })
}

function createRenderer(mathPlugin) {
  const md = new MarkdownIt({ html: true, breaks: true, linkify: false, typographer: false })
  // 「行首四个空格」是首行缩进，不是代码块：代码一律用 ``` 围起来
  md.disable('code')
  md.use(firstLineIndent).use(cjkStrikethrough).use(headingAnchors).use(taskLists)
  if (mathPlugin) md.use(mathPlugin, { throwOnError: false })

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx]
    const lang = md.utils.unescapeAll(token.info || '').trim().split(/\s+/)[0].toLowerCase()
    return renderCodeBlock(token.content, lang)
  }

  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const href = token.attrGet('href') || ''
    if (/^https?:\/\//i.test(href)) {
      token.attrSet('target', '_blank')
      token.attrSet('rel', 'noopener noreferrer')
    } else {
      token.attrSet('href', withBase(href))
    }
    return self.renderToken(tokens, idx, options)
  }

  const renderImage = md.renderer.rules.image
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const src = token.attrGet('src') || ''
    token.attrSet('src', env.resolveImage?.(src) || withBase(src))
    token.attrSet('loading', 'lazy')
    token.attrSet('decoding', 'async')
    return renderImage(tokens, idx, options, env, self)
  }

  md.renderer.rules.table_open = () => '<div class="table-wrap"><table>\n'
  md.renderer.rules.table_close = () => '</table></div>\n'
  return md
}

const baseRenderer = createRenderer()
let mathRenderer = null
let mathLoading = null

/** 正文里是否可能包含公式（$…$ 或 $$…$$）。 */
export const needsMath = source => /\$\$|\$[^\s$][^$\n]*\$/.test(source)

export const isMathReady = () => Boolean(mathRenderer)

/** 按需加载 KaTeX 及其样式；加载失败时公式按原文显示。 */
export function loadMath() {
  mathLoading ||= Promise.all([import('@vscode/markdown-it-katex'), import('katex/dist/katex.min.css')]).then(
    ([module]) => {
      // 该插件是 CommonJS 模块，不同打包环境下默认导出所在的层级不同
      const plugin = [module.default?.default, module.default, module].find(item => typeof item === 'function')
      if (plugin) mathRenderer = createRenderer(plugin)
    }
  )
  return mathLoading
}

/**
 * 同步渲染。若正文含公式但 KaTeX 尚未加载，公式会按原文输出，
 * 需要完整效果时请使用 renderMarkdownAsync。
 *
 * @param {string} source
 * @param {{ resolveImage?: (src: string) => string | undefined }} [options]
 * @returns {{ html: string, headings: { id: string, text: string, level: number }[] }}
 */
export function renderMarkdown(source = '', { resolveImage } = {}) {
  const env = { headings: [], resolveImage }
  const renderer = mathRenderer && needsMath(source) ? mathRenderer : baseRenderer
  const html = renderer.render(String(source), env)
  return { html, headings: env.headings }
}

export async function renderMarkdownAsync(source = '', options) {
  if (needsMath(source)) await loadMath().catch(() => {})
  return renderMarkdown(source, options)
}
