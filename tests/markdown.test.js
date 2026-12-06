import { describe, expect, it } from 'vitest'
import { needsMath, renderMarkdown, renderMarkdownAsync, slugifyHeading } from '../apps/web/src/utils/markdown.js'

describe('markdown renderer', () => {
  it('renders strikethrough next to Chinese punctuation', () => {
    const { html } = renderMarkdown('二选一~~（Cpp另说）~~。想法😢~~（真没招了）~~。正文，~~仅删除这段~~，其余正常。')
    expect(html).toContain('二选一<del>（Cpp另说）</del>。')
    expect(html).toContain('想法😢<del>（真没招了）</del>。')
    expect(html).toContain('正文，<del>仅删除这段</del>，其余正常。')
  })

  it('keeps markdown inside strikethrough and leaves code untouched', () => {
    const { html } = renderMarkdown('~~**粗体**~~ 和 `~~代码~~`\n\n```\n~~fenced~~\n```')
    expect(html).toContain('<del><strong>粗体</strong></del>')
    expect(html).toContain('<code>~~代码~~</code>')
    expect(html).toContain('~~fenced~~')
    expect(html).not.toContain('<del>fenced</del>')
  })

  it('collects headings with readable, unique anchors', () => {
    const { html, headings } = renderMarkdown('# 使用方法（举例）：\n## 1. 总体结构\n## 1. 总体结构\n##### 太深的标题')
    expect(headings).toEqual([
      { id: '使用方法举例', text: '使用方法（举例）：', level: 1 },
      { id: '1-总体结构', text: '1. 总体结构', level: 2 },
      { id: '1-总体结构-2', text: '1. 总体结构', level: 2 }
    ])
    expect(html).toContain('<h5 id="太深的标题">')
    expect(slugifyHeading('Hello  World!')).toBe('hello-world')
  })

  it('wraps code blocks with a language label and a copy button', () => {
    const { html } = renderMarkdown('```js\nconst a = 1\n```')
    expect(html).toContain('<span class="code-block__lang">js</span>')
    expect(html).toContain('data-copy-code')
    expect(html).toContain('<code class="language-js">')
  })

  it('renders four leading spaces as a first-line indent instead of a code block', () => {
    const indent = '\u2003\u2003'
    expect(renderMarkdown('---\n    唉，还是继续做 Go 项目吧').html).toBe(`<hr>\n<p>${indent}唉，还是继续做 Go 项目吧</p>\n`)
    // 每个缩进的行另起一段，后面没有缩进的行仍属于这一段
    expect(renderMarkdown('    第一行\n    第二行\n不缩进').html).toBe(`<p>${indent}第一行</p>\n<p>${indent}第二行<br>\n不缩进</p>\n`)
    expect(renderMarkdown('开头不缩进\n    缩进\n\n    另一段').html).toBe(
      `<p>开头不缩进</p>\n<p>${indent}缩进</p>\n<p>${indent}另一段</p>\n`
    )
    expect(renderMarkdown('\t用 Tab 缩进').html).toBe(`<p>${indent}用 Tab 缩进</p>\n`)
    expect(renderMarkdown('  两个空格不算').html).toBe('<p>两个空格不算</p>\n')
    expect(renderMarkdown('    **加粗**开头').html).toBe(`<p>${indent}<strong>加粗</strong>开头</p>\n`)
    // 与旧的 &emsp;&emsp; 写法渲染结果相同
    expect(renderMarkdown('    正文').html).toBe(renderMarkdown('&emsp;&emsp;正文').html)
  })

  it('leaves indentation inside lists and quotes alone', () => {
    const { html } = renderMarkdown('- 列表\n\n      列表里的段落\n\n> 引用\n>     引用里的缩进')
    expect(html).toContain('<p>列表里的段落</p>')
    expect(html).toContain('引用里的缩进</p>')
    expect(html).not.toContain('\u2003')
    expect(html).not.toContain('code-block')
  })

  it('detects CMake in unlabeled code blocks', () => {
    const { html } = renderMarkdown('```\ncmake_minimum_required(VERSION 3.15)\nproject(Demo VERSION 1.0 LANGUAGES CXX)\nadd_executable(Demo main.cpp)\n```')
    expect(html).toContain('class="language-cmake"')
  })

  it('opens external links in a new tab and keeps internal links in place', () => {
    const { html } = renderMarkdown('[外部](https://example.com) [站内](/articles/foo) [锚点](#bar)')
    expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">')
    expect(html).toContain('<a href="/articles/foo">')
    expect(html).toContain('<a href="#bar">')
  })

  it('lazy-loads images and lets the caller resolve local previews', () => {
    const { html } = renderMarkdown('![图](/image/a.png) ![远程](https://x.test/b.png)', {
      resolveImage: src => (src === '/image/a.png' ? 'blob:preview' : undefined)
    })
    expect(html).toContain('src="blob:preview"')
    expect(html).toContain('src="https://x.test/b.png"')
    expect(html).toContain('loading="lazy"')
  })

  it('renders task lists and scrollable tables', () => {
    const { html } = renderMarkdown('- [ ] 待办\n- [x] 完成\n\n| a | b |\n| - | - |\n| 1 | 2 |')
    expect(html).toContain('<li class="task-list-item"><input type="checkbox" disabled> 待办</li>')
    expect(html).toContain('<input type="checkbox" disabled checked> 完成')
    expect(html).toContain('<div class="table-wrap"><table>')
  })

  it('loads KaTeX only for content with formulas', async () => {
    expect(needsMath('价格是 5 元')).toBe(false)
    expect(needsMath('质能方程 $E=mc^2$')).toBe(true)
    const { html } = await renderMarkdownAsync('质能方程 $E=mc^2$\n\n$$\n\\int_0^1 x\\,dx\n$$')
    expect(html).toContain('class="katex"')
    expect(html).toContain('katex-display')
  })
})
