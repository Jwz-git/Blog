import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import { checkInternalLinks, loadArticles, parseArticle } from '../packages/content/src/articles.ts'
import { renderRss, renderSitemap } from '../packages/content/src/feeds.ts'
import { articleFileName, toMarkdownFile } from '../packages/content/src/serialize.ts'
import { excerpt, plainText } from '../packages/content/src/text.ts'

const root = resolve(import.meta.dirname, '..')
const load = options =>
  loadArticles({ contentDir: resolve(root, 'content/articles'), publicDir: resolve(root, 'apps/web/public'), ...options })

const source = fields =>
  ['---', ...Object.entries(fields).map(([key, value]) => `${key}: ${value}`), '---', '', '正文内容'].join('\n')
const valid = { title: '标题', slug: 'a-post', date: '2026-01-02', type: '知识', tags: '["笔记"]' }
const parse = (fields, assetExists = () => true) => parseArticle('test.md', source(fields), { assetExists })

describe('content articles', () => {
  it('loads every article with unique slugs and derived fields', async () => {
    const articles = await load({ production: true })
    expect(articles.length).toBeGreaterThan(0)
    expect(new Set(articles.map(article => article.slug)).size).toBe(articles.length)
    for (const article of articles) {
      expect(article.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      expect(article.summary.length).toBeGreaterThan(0)
      expect(article.readingMinutes).toBeGreaterThan(0)
      expect(article.markdown.length).toBeGreaterThan(0)
      expect(article.markdown).not.toContain('\r')
      expect(article.summary).not.toMatch(/&(?:emsp|ensp|nbsp);/i)
      expect(article.searchText).not.toMatch(/&(?:emsp|ensp|nbsp);/i)
    }
  })

  it('sorts articles newest first', async () => {
    const dates = (await load()).map(article => article.date)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('rejects invalid front matter with a helpful message', () => {
    expect(() => parse({ ...valid, slug: 'Bad Slug' })).toThrow('slug 仅允许小写字母、数字和连字符')
    expect(() => parse({ ...valid, date: '2026-02-30' })).toThrow('date 日期无效')
    expect(() => parse({ ...valid, tags: '[]' })).toThrow('缺少 tags')
    expect(() => parse({ ...valid, title: '""' })).toThrow('缺少 title')
    expect(() => parse({ ...valid, cover: '/image/missing.png' }, () => false)).toThrow('封面不存在')
  })

  it('falls back to an excerpt when no summary is given', () => {
    const article = parse(valid)
    expect(article.summary).toBe('正文内容')
    expect(article.updated).toBe('2026-01-02')
    expect(excerpt('一二三四五', 3)).toBe('一二三…')
    expect(plainText('**加粗** [链接](https://x.test) `code` &emsp;文字')).toBe('加粗 链接 文字')
  })
})

describe('internal links', () => {
  const slugs = new Set(['cmake-notes'])
  const check = markdown => () => checkInternalLinks({ markdown, source: 'test.md' }, slugs)

  it('accepts links to published articles, external sites and assets', () => {
    expect(
      check('[笔记](/articles/cmake-notes#小节) [外链](https://example.com) [列表](/articles?tag=笔记) ![图](/image/1.png)')
    ).not.toThrow()
    expect(check('```md\n[示例](/articles/missing)\n```\n`[行内](/#/articles/1)`')).not.toThrow()
  })

  it('rejects missing articles, legacy hash links and hard-coded base paths', () => {
    expect(check('[旧文](/articles/missing)')).toThrow('test.md: 链接指向不存在或未发布的文章: /articles/missing')
    expect(check('[旧文](/Blog/#/articles/6)')).toThrow('旧版地址')
    expect(check('[旧文](/Blog/articles/cmake-notes)')).toThrow('/Blog 前缀')
  })
})

describe('article files from the writing studio', () => {
  const draft = {
    title: '标题: 带 "引号" 与 #井号',
    slug: 'studio-post',
    date: '2026-03-01',
    type: '随笔',
    tags: ['思考', 'C++'],
    cover: '/image/1.jpg',
    coverPosition: 'center',
    summary: '一句话摘要',
    series: '',
    body: '## 小节\r\n\r\n正文'
  }

  it('serializes to a file the content pipeline accepts', () => {
    const file = toMarkdownFile(draft)
    expect(file.startsWith('---\ntitle: "标题: 带 \\"引号\\" 与 #井号"\nslug: studio-post\n')).toBe(true)
    const article = parseArticle('studio.md', file, { assetExists: () => true })
    expect(article).toMatchObject({
      title: draft.title,
      slug: 'studio-post',
      date: '2026-03-01',
      type: '随笔',
      tags: ['思考', 'C++'],
      cover: '/image/1.jpg',
      summary: '一句话摘要',
      series: null
    })
    expect(article.markdown).toBe('\n## 小节\n\n正文\n')
  })

  it('names files after the title', () => {
    expect(articleFileName({ title: 'a/b:c', slug: 'x' })).toBe('a-b-c.md')
    expect(articleFileName({ title: '  ', slug: 'x' })).toBe('x.md')
  })
})

describe('feeds', () => {
  const site = { url: 'https://blog.test', title: "Jwz's Blog", description: '描述 & 说明' }

  it('renders RSS with escaped text and absolute links', async () => {
    const articles = await load({ production: true })
    const rss = renderRss(articles, site)
    expect(rss).toContain('<title>Jwz&apos;s Blog</title>')
    expect(rss).toContain('<description>描述 &amp; 说明</description>')
    expect(rss).toContain(`<link>https://blog.test/articles/${articles[0].slug}</link>`)
    expect(rss).toContain('<atom:link href="https://blog.test/rss.xml"')
  })

  it('lists real pages in the sitemap', async () => {
    const articles = await load({ production: true })
    const sitemap = renderSitemap(articles, site)
    expect(sitemap).toContain('<loc>https://blog.test/</loc>')
    expect(sitemap).toContain('<loc>https://blog.test/about</loc>')
    expect(sitemap).toContain(`<loc>https://blog.test/articles/${articles[0].slug}</loc><lastmod>${articles[0].updated}</lastmod>`)
    expect(sitemap).not.toContain('/tags/')
  })
})
