import type { Article } from './articles.js'

export interface SiteInfo {
  /** 站点地址，不以 / 结尾，例如 https://blog.example.com 或 https://user.github.io/Blog */
  url: string
  title: string
  description: string
}

const xml = (value: string): string =>
  value.replace(/[<>&'"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char] || char)

const articleUrl = (site: SiteInfo, slug: string) => `${site.url}/articles/${slug}`

/** 最近一次更新的日期；输出不依赖构建时间，重复构建结果保持一致。 */
const latestUpdate = (articles: Article[]) =>
  articles.reduce((latest, article) => (article.updated > latest ? article.updated : latest), '')

export function renderRss(articles: Article[], site: SiteInfo): string {
  const latest = latestUpdate(articles)
  const items = articles.map(article =>
    [
      '    <item>',
      `      <title>${xml(article.title)}</title>`,
      `      <link>${articleUrl(site, article.slug)}</link>`,
      `      <guid isPermaLink="true">${articleUrl(site, article.slug)}</guid>`,
      `      <pubDate>${new Date(`${article.date}T00:00:00Z`).toUTCString()}</pubDate>`,
      ...article.tags.map(tag => `      <category>${xml(tag)}</category>`),
      `      <description>${xml(article.summary)}</description>`,
      '    </item>'
    ].join('\n')
  )
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${xml(site.title)}</title>`,
    `    <link>${site.url}/</link>`,
    `    <description>${xml(site.description)}</description>`,
    '    <language>zh-CN</language>',
    `    <atom:link href="${site.url}/rss.xml" rel="self" type="application/rss+xml"/>`,
    ...(latest ? [`    <lastBuildDate>${new Date(`${latest}T00:00:00Z`).toUTCString()}</lastBuildDate>`] : []),
    ...items,
    '  </channel>',
    '</rss>',
    ''
  ].join('\n')
}

export function renderSitemap(articles: Article[], site: SiteInfo): string {
  const latest = latestUpdate(articles)
  const pages = [
    { path: '/', lastmod: latest },
    { path: '/articles', lastmod: latest },
    { path: '/friendlink', lastmod: '' },
    { path: '/about', lastmod: '' },
    ...articles.map(article => ({ path: `/articles/${article.slug}`, lastmod: article.updated }))
  ]
  const urls = pages.map(({ path, lastmod }) =>
    lastmod
      ? `  <url><loc>${site.url}${path}</loc><lastmod>${lastmod}</lastmod></url>`
      : `  <url><loc>${site.url}${path}</loc></url>`
  )
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    ''
  ].join('\n')
}

export const renderRobots = (site: SiteInfo): string => `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`
