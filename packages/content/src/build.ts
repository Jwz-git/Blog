/**
 * 内容构建入口：
 *   tsx packages/content/src/build.ts               生成开发环境数据（包含草稿）
 *   tsx packages/content/src/build.ts --production  生成生产数据（排除草稿）
 *   tsx packages/content/src/build.ts --check       只做校验，不写文件
 *
 * 产物：apps/web/src/generated/articles.js，以及 public 下的 rss.xml、sitemap.xml、robots.txt。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { loadArticles } from './articles.js'
import { renderRobots, renderRss, renderSitemap, type SiteInfo } from './feeds.js'

const root = resolve(import.meta.dirname, '../../..')
const contentDir = join(root, 'content/articles')
const publicDir = join(root, 'apps/web/public')
const outputFile = join(root, 'apps/web/src/generated/articles.js')

const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production')
const checkOnly = process.argv.includes('--check')
const base = process.env.VITE_BASE_PATH || '/'

const site: SiteInfo = {
  url: (process.env.SITE_URL || 'https://jwz-git.github.io/Blog').replace(/\/$/, ''),
  title: "Jwz's Blog",
  description: 'Jwz 的个人博客，记录编程学习中的技术笔记，也写写生活里的随笔。'
}

async function run() {
  const articles = await loadArticles({ contentDir, publicDir, production })
  if (checkOnly) {
    console.log(`内容校验通过：${articles.length} 篇文章`)
    return
  }

  await mkdir(dirname(outputFile), { recursive: true })
  await writeFile(
    outputFile,
    `// 此文件由 packages/content/src/build.ts 自动生成，请勿手动修改\nexport const articles = ${JSON.stringify(articles, null, 2)}\n`,
    'utf8'
  )
  await writeFile(join(publicDir, 'rss.xml'), renderRss(articles, site))
  await writeFile(join(publicDir, 'sitemap.xml'), renderSitemap(articles, site))
  await writeFile(join(publicDir, 'robots.txt'), renderRobots(site))
  console.log(`内容构建完成：${articles.length} 篇文章，base=${base}`)
}

run().catch(error => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
