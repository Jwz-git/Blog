/**
 * 把写作台里的文章序列化成 content/articles 下的 Markdown 文件（YAML Front Matter + 正文）。
 * 输出格式与仓库现有文章保持一致，可以直接被构建脚本读取和校验。
 */
export interface ArticleFile {
  title: string
  slug: string
  date: string
  updated?: string
  type: string
  tags: string[]
  cover?: string
  coverPosition?: string
  summary?: string
  draft?: boolean
  featured?: boolean
  series?: string | null
  body: string
}

/** 简单值直接输出，含特殊字符时使用双引号字符串（JSON 字符串同时是合法的 YAML 双引号标量）。 */
const scalar = (value: string): string => (/^[\p{Letter}\p{Number}_./-]+$/u.test(value) ? value : JSON.stringify(value))

const quoted = (value: string): string => JSON.stringify(value)

export function toMarkdownFile(article: ArticleFile): string {
  const lines = [
    '---',
    `title: ${quoted(article.title)}`,
    `slug: ${article.slug}`,
    `date: ${article.date}`,
    `updated: ${article.updated || article.date}`,
    `type: ${scalar(article.type)}`,
    'tags:',
    ...article.tags.map(tag => `  - ${quoted(tag)}`),
    ...(article.cover ? [`cover: ${scalar(article.cover)}`] : []),
    `coverPosition: ${scalar(article.coverPosition || 'center')}`,
    ...(article.summary?.trim() ? [`summary: ${quoted(article.summary.trim())}`] : []),
    `draft: ${Boolean(article.draft)}`,
    `featured: ${Boolean(article.featured)}`,
    `series: ${article.series ? quoted(article.series) : 'null'}`,
    '---',
    ''
  ]
  return `${lines.join('\n')}\n${article.body.replace(/\r\n?/g, '\n').trim()}\n`
}

/** 文件名沿用仓库习惯：以标题命名，去掉文件系统不允许的字符。 */
export const articleFileName = (article: Pick<ArticleFile, 'title' | 'slug'>): string => {
  const name = article.title.replace(/[\\/:*?"<>|]/g, '-').trim()
  return `${name || article.slug}.md`
}
