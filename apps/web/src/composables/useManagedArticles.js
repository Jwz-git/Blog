/**
 * 文章数据源。
 *
 * - 静态部署：直接使用构建生成的文章（仓库里的 Markdown）。
 * - VPS 部署：额外合并写作台保存在本浏览器里的记录。
 *
 * 本地只保存「写作台产生的内容」：新建的草稿/文章，以及被改动、删除过的仓库文章。
 * 没改过的仓库文章每次都从构建数据读取，保证读者总能看到最新版本。
 * 写作台里写的文章导出、放进仓库并重新部署后，本地那份会交给仓库版本，不会出现两篇（见 mergeRecords）。
 */
import { computed, ref } from 'vue'
import { countWords, excerpt, plainText, readingMinutes } from '@jwz/content/text'
import { articles as staticArticles } from '../generated/articles.js'
import { serverFeaturesEnabled } from '../config/server.js'
import { moveImages } from '../utils/imageStore.js'

const STORAGE_KEY = 'jwz-managed-articles-v1'
const STATIC_PREFIX = 'static-'
const CONTENT_FIELDS = ['title', 'slug', 'date', 'type', 'tags', 'series', 'summary', 'cover', 'coverPosition', 'body']

const midnight = date => `${date}T00:00:00.000Z`
export const isStaticRecord = record => String(record?.id || '').startsWith(STATIC_PREFIX)

export const staticRecordOf = (article, index = 0) => ({
  id: `${STATIC_PREFIX}${article.slug}`,
  status: 'published',
  draftOrder: index,
  createdAt: midnight(article.date),
  publishedAt: midnight(article.date),
  updatedAt: midnight(article.updated || article.date),
  content: {
    title: article.title,
    slug: article.slug,
    date: article.date,
    type: article.type,
    tags: [...article.tags],
    series: article.series || '',
    summary: article.summary || '',
    cover: article.cover || '',
    coverPosition: article.coverPosition || 'center',
    body: article.markdown || ''
  }
})

const normalizeValue = (field, value) => {
  if (field === 'tags') return Array.isArray(value) ? value.map(String) : []
  if (field === 'body') return String(value ?? '').replace(/\r\n?/g, '\n')
  return String(value ?? '')
}

/** 比较两份文章内容是否相同（忽略换行符差异）。 */
export const sameContent = (a = {}, b = {}) =>
  CONTENT_FIELDS.every(
    field => JSON.stringify(normalizeValue(field, a[field])) === JSON.stringify(normalizeValue(field, b[field]))
  )

const bodyOf = content => String(content?.body ?? '').replace(/\r\n?/g, '\n').trim()

/**
 * 判断本地内容和仓库内容是不是同一版时用的规范形式：文章导出成 Markdown 文件、
 * 再由构建读回来以后，正文首尾的空行、没填摘要时自动生成的摘要都会有出入，这些不算改动。
 */
function comparable(content = {}) {
  const text = field => String(content[field] ?? '').trim()
  const body = bodyOf(content)
  return JSON.stringify([
    text('title'),
    text('slug'),
    text('date'),
    text('type'),
    Array.isArray(content.tags) ? content.tags.map(tag => String(tag).trim()) : [],
    text('series'),
    text('summary') || excerpt(plainText(body)),
    text('cover'),
    text('coverPosition') || 'center',
    body
  ])
}

const sameVersion = (a, b) => comparable(a) === comparable(b)

/** 内容指纹（FNV-1a）。导出时记下，之后用来判断导出以后本地有没有再改过。 */
export function contentHash(content) {
  const source = comparable(content)
  let hash = 0x811c9dc5
  for (let index = 0; index < source.length; index += 1) hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193)
  return (hash >>> 0).toString(36)
}

const unchangedSinceExport = record => Boolean(record.exported) && record.exported.hash === contentHash(record.content)

/** 仓库文章的本地记录是否需要保留（即本地有改动或状态变化）。 */
function isLocalOverride(record, fresh) {
  if (record.status !== 'published') return true
  if (!fresh) return record.modified === true
  if (sameVersion(record.content, fresh.content)) return false
  // 导出之后本地没再改过，仓库版本却变了：导出的内容已经进了仓库（可能又在仓库里改过），以仓库为准
  if (unchangedSinceExport(record) && record.exported.base !== contentHash(fresh.content)) return false
  // 旧版本会把所有仓库文章原样缓存；只有在写作台里保存过（时间不是零点）的才算本地修改
  return record.modified === true || !String(record.updatedAt || '').endsWith('T00:00:00.000Z')
}

/**
 * 写作台新建的文章在仓库里对应的那篇：slug 相同；导出后在仓库里改过 slug 的，按标题加日期或完全相同的正文找。
 * 只看发布过或导出过的文章：从没导出过的草稿即使和仓库文章撞了 slug，也是另一篇。
 */
function repositoryMatch(record, statics, staticBySlug) {
  if (record.status !== 'published' && !(record.status === 'draft' && record.exported)) return null
  const { slug, title, date } = record.content
  const name = String(title ?? '').trim()
  const body = bodyOf(record.content)
  const sameArticle = item =>
    (name && item.content.title === name && item.content.date === date) || (body && bodyOf(item.content) === body)
  return staticBySlug.get(slug) || statics.find(sameArticle) || null
}

/** 进了仓库的本地文章能不能直接交给仓库版本：内容相同，或者导出之后本地没再改过。 */
function supersededBy(record, repository) {
  if (sameVersion(record.content, repository.content)) return true
  if (record.exported) return unchangedSinceExport(record)
  // 以前导出的记录没有导出标记：正文和仓库一致，差别只是之后在仓库里补的信息（比如摘要）
  return bodyOf(record.content) === bodyOf(repository.content)
}

/**
 * 合并构建数据与本地记录：本地改动覆盖同名仓库文章，其余仓库文章始终使用最新构建结果。
 * 写作台新建的文章进了仓库以后交给仓库版本；导出后本地又改过的，转成那篇仓库文章的本地修改，
 * 记录 id 随之改变，onAdopt(旧 id, 新 id) 用来把它的图片一起移过去。
 */
export function mergeRecords(stored, statics, { onAdopt } = {}) {
  const staticById = new Map(statics.map(record => [record.id, record]))
  const staticBySlug = new Map(statics.map(record => [record.content.slug, record]))
  const overrides = new Map()
  const local = []
  for (const record of Array.isArray(stored) ? stored : []) {
    if (!record?.id || !record.content) continue
    if (!isStaticRecord(record)) {
      local.push(record)
      continue
    }
    const fresh = staticById.get(record.id)
    if (isLocalOverride(record, fresh)) overrides.set(record.id, { ...record, modified: true })
  }
  const kept = []
  for (const record of local) {
    const repository = repositoryMatch(record, statics, staticBySlug)
    // 仓库里那篇在本地已经改过、撤回或删除过时不动它们：那是在写作台里特意做的处理
    if (!repository || overrides.has(repository.id)) {
      kept.push(record)
      continue
    }
    if (supersededBy(record, repository)) continue
    const adopted = { ...record, id: repository.id, modified: true, content: { ...record.content, slug: repository.content.slug } }
    delete adopted.exported
    overrides.set(repository.id, adopted)
    onAdopt?.(record.id, repository.id)
  }
  const merged = statics.map(record => overrides.get(record.id) || record)
  for (const [id, record] of overrides) if (!staticById.has(id)) merged.push(record)
  return [...merged, ...kept]
}

/** 需要写入本地存储的记录：本地新建的，以及改动过的仓库文章。 */
export const recordsToStore = records => records.filter(record => !isStaticRecord(record) || record.modified)

const readStored = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
  } catch {
    return []
  }
}

const staticRecords = staticArticles.map(staticRecordOf)
const staticBySlug = new Map(staticArticles.map(article => [article.slug, article]))

export const managedArticleRecords = ref(
  serverFeaturesEnabled ? mergeRecords(readStored(), staticRecords, { onAdopt: moveImages }) : []
)

export function persistManagedArticles() {
  if (!serverFeaturesEnabled) return
  const records = recordsToStore(managedArticleRecords.value)
  try {
    if (records.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    else localStorage.removeItem(STORAGE_KEY)
  } catch (error) {
    console.warn('写作台记录保存失败', error)
  }
}

// 清理旧版本写入的整份缓存，只留下真正的本地改动
if (serverFeaturesEnabled) persistManagedArticles()

/** 仓库文章的原始版本，用于「恢复为仓库版本」。 */
export const repositoryVersionOf = record => {
  const article = isStaticRecord(record) && staticBySlug.get(record.id.slice(STATIC_PREFIX.length))
  return article ? staticRecordOf(article) : null
}

/** 导出时记下的版本：导出内容的指纹，以及当时仓库版本的指纹（写作台新建的文章没有仓库版本）。 */
export const exportStamp = (record, repository = repositoryVersionOf(record)) => ({
  hash: contentHash(record.content),
  base: repository ? contentHash(repository.content) : ''
})

const toPublicArticle = record => {
  const content = record.content
  const original = isStaticRecord(record) && !record.modified ? staticBySlug.get(content.slug) : null
  if (original) return original
  const text = plainText(content.body || '')
  const words = countWords(text)
  return {
    ...content,
    tags: Array.isArray(content.tags) ? content.tags : [],
    series: content.series || null,
    summary: content.summary || excerpt(text),
    updated: String(record.updatedAt || content.date).slice(0, 10),
    markdown: content.body || '',
    searchText: `${content.title} ${content.summary || ''} ${text}`.toLowerCase(),
    words,
    readingMinutes: readingMinutes(words),
    recordId: record.id
  }
}

const publishedTime = record => record.createdAt || record.publishedAt || midnight(record.content.date)

export const publishedArticles = computed(() => {
  if (!serverFeaturesEnabled) return staticArticles
  const seen = new Set()
  return managedArticleRecords.value
    .filter(record => record.status === 'published')
    .sort((a, b) => publishedTime(b).localeCompare(publishedTime(a)))
    .map(toPublicArticle)
    .filter(article => !seen.has(article.slug) && seen.add(article.slug))
})

export function createManagedArticle(content) {
  // randomUUID 只在安全上下文可用；内网 HTTP 调试时使用兼容 ID
  const id = globalThis.crypto?.randomUUID?.() || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const record = {
    id,
    status: 'draft',
    draftOrder: -Date.now(),
    createdAt: null,
    publishedAt: null,
    updatedAt: new Date().toISOString(),
    content
  }
  managedArticleRecords.value.unshift(record)
  persistManagedArticles()
  return record
}
