import { articleFileName, toMarkdownFile } from '@jwz/content/serialize'

const pad = value => String(value).padStart(2, '0')

/** 本地日期 YYYY-MM-DD（toISOString 是 UTC，凌晨时会差一天）。 */
export const localDate = (value = new Date()) => {
  const date = new Date(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** 英文标题转 slug；中文标题会得到空字符串，由调用方生成兜底值。 */
export const slugify = value =>
  String(value || '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .replace(/^-|-$/g, '')

/** 生成与仓库 content/articles 下格式一致的 Markdown 文件内容。 */
export function articleSource(record, content) {
  const updated = record?.updatedAt ? localDate(record.updatedAt) : content.date
  return toMarkdownFile({
    ...content,
    updated: updated > content.date ? updated : content.date,
    draft: record?.status === 'draft',
    featured: false
  })
}

const download = (blob, name) => {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * 导出文章包（zip），解压到仓库根目录即可：
 *   content/articles/<标题>.md
 *   apps/web/public/image/<图片>
 * 只打包正文或封面实际引用到、且在本次编辑中添加过的图片。
 */
export async function downloadArticlePackage(record, content, files = []) {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  zip.file(`content/articles/${articleFileName(content)}`, articleSource(record, content))
  const referenced = files.filter(
    item => content.cover === `/image/${item.name}` || content.body.includes(`/image/${item.name}`)
  )
  for (const item of referenced) zip.file(`apps/web/public/image/${item.name}`, item.file)
  const blob = await zip.generateAsync({ type: 'blob' })
  download(blob, `${content.slug || 'article'}.zip`)
  return { images: referenced.length }
}
