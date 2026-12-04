import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import matter from 'gray-matter'
import { countWords, excerpt, plainText, readingMinutes } from './text.js'

export interface FrontMatter {
  title?: unknown
  slug?: unknown
  date?: unknown
  updated?: unknown
  type?: unknown
  tags?: unknown
  cover?: unknown
  coverPosition?: unknown
  summary?: unknown
  draft?: unknown
  featured?: unknown
  series?: unknown
}

export interface Article {
  title: string
  slug: string
  date: string
  updated: string
  type: string
  tags: string[]
  cover: string
  coverPosition: string
  summary: string
  draft: boolean
  featured: boolean
  series: string | null
  words: number
  readingMinutes: number
  markdown: string
  searchText: string
  source: string
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

class ContentError extends Error {
  constructor(file: string, message: string) {
    super(`${file}: ${message}`)
    this.name = 'ContentError'
  }
}

const isoDate = (value: unknown, field: string, file: string): string => {
  const raw = value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new ContentError(file, `${field} 必须为 YYYY-MM-DD`)
  const date = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    throw new ContentError(file, `${field} 日期无效`)
  }
  return raw
}

const requiredText = (value: unknown, field: string, file: string): string => {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
  if (!text) throw new ContentError(file, `缺少 ${field}`)
  return text
}

/**
 * 校验并规范化一篇文章。
 * assetExists 用于检查以 / 开头的本地资源（相对于 apps/web/public）是否存在。
 */
export function parseArticle(
  file: string,
  source: string,
  { assetExists }: { assetExists: (publicPath: string) => boolean }
): Article {
  const parsed = matter(source.replace(/\r\n?/g, '\n'))
  const fm = parsed.data as FrontMatter
  const content = parsed.content
  // YAML 会把未加引号的日期转成 Date，并把 2026-02-30 这类非法日期悄悄进位成 3 月 2 日；
  // 因此日期字段优先取 Front Matter 原文来校验
  const rawDate = (key: 'date' | 'updated') => {
    const value = fm[key]
    if (!(value instanceof Date)) return value
    return new RegExp(`^${key}\\s*:\\s*['"]?([^'"\\s#]+)`, 'm').exec(parsed.matter)?.[1] ?? value
  }

  const title = requiredText(fm.title, 'title', file)
  const slug = requiredText(fm.slug, 'slug', file)
  if (!SLUG_PATTERN.test(slug)) throw new ContentError(file, 'slug 仅允许小写字母、数字和连字符')
  if (fm.date === undefined || fm.date === null || fm.date === '') throw new ContentError(file, '缺少 date')
  const type = requiredText(fm.type, 'type', file)
  if (!Array.isArray(fm.tags) || !fm.tags.length) throw new ContentError(file, '缺少 tags')
  if (!fm.tags.every(tag => typeof tag === 'string' && tag.trim())) throw new ContentError(file, 'tags 必须是非空字符串列表')
  const tags = (fm.tags as string[]).map(tag => tag.trim())

  const cover = typeof fm.cover === 'string' ? fm.cover.trim() : ''
  if (cover && !assetExists(cover)) throw new ContentError(file, `封面不存在: ${cover}`)
  for (const match of content.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+[^)]*)?\)/g)) {
    const resource = decodeURIComponent(match[1])
    if (!/^(https?:|data:)/.test(resource) && !assetExists(resource)) {
      throw new ContentError(file, `正文资源不存在: ${resource}`)
    }
  }

  const date = isoDate(rawDate('date'), 'date', file)
  const text = plainText(content)
  const words = countWords(text)
  const summary = typeof fm.summary === 'string' && fm.summary.trim() ? fm.summary.trim() : excerpt(text)

  return {
    title,
    slug,
    date,
    updated: fm.updated ? isoDate(rawDate('updated'), 'updated', file) : date,
    type,
    tags,
    cover,
    coverPosition: typeof fm.coverPosition === 'string' && fm.coverPosition ? fm.coverPosition : 'center',
    summary,
    draft: Boolean(fm.draft),
    featured: Boolean(fm.featured),
    series: typeof fm.series === 'string' && fm.series.trim() ? fm.series.trim() : null,
    words,
    readingMinutes: readingMinutes(words),
    markdown: content,
    searchText: text.toLowerCase(),
    source: file
  }
}

/**
 * 检查正文里的站内链接：/articles/<slug> 必须指向会被发布的文章；
 * 旧版哈希路由的 #/ 地址和写死的 /Blog/ 前缀在新站点上都会失效。代码块里的内容不检查。
 */
export function checkInternalLinks(article: Pick<Article, 'markdown' | 'source'>, slugs: ReadonlySet<string>) {
  const prose = article.markdown.replace(/(```|~~~)[\s\S]*?\1/g, '').replace(/`[^`\n]*`/g, '')
  for (const match of prose.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+[^)]*)?\)/g)) {
    const href = match[1]
    if (!href.startsWith('/') || href.startsWith('//')) continue
    if (href.includes('#/')) {
      throw new ContentError(article.source, `链接使用了旧版地址: ${href}，请改成 /articles/<slug>`)
    }
    if (/^\/Blog(?:[/?#]|$)/.test(href)) {
      throw new ContentError(article.source, `站内链接不要带 /Blog 前缀，构建时会自动加上: ${href}`)
    }
    const slug = /^\/articles\/([^/?#]+)/.exec(href)?.[1]
    if (slug && !slugs.has(decodeURIComponent(slug))) {
      throw new ContentError(article.source, `链接指向不存在或未发布的文章: ${href}`)
    }
  }
}

/** 读取目录下的全部文章：校验 slug 唯一和站内链接，按发布日期从新到旧排序；production 时排除草稿。 */
export async function loadArticles({
  contentDir,
  publicDir,
  production = false
}: {
  contentDir: string
  publicDir: string
  production?: boolean
}): Promise<Article[]> {
  const files = (await readdir(contentDir)).filter(file => file.endsWith('.md')).sort()
  const assetExists = (publicPath: string) => existsSync(join(publicDir, publicPath.replace(/^\//, '')))
  const slugs = new Map<string, string>()
  const articles: Article[] = []

  for (const file of files) {
    const article = parseArticle(file, await readFile(join(contentDir, file), 'utf8'), { assetExists })
    const duplicate = slugs.get(article.slug)
    if (duplicate) throw new ContentError(file, `slug 与 ${duplicate} 重复: ${article.slug}`)
    slugs.set(article.slug, file)
    if (production && article.draft) continue
    articles.push(article)
  }

  const published = new Set(articles.map(article => article.slug))
  for (const article of articles) checkInternalLinks(article, published)

  return articles.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}
