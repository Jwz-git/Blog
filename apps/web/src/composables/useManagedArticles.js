/**
 * 文章数据源。
 *
 * - 静态部署：直接使用构建生成的文章（仓库里的 Markdown）。
 * - VPS 部署：额外合并写作台保存在本浏览器里的记录。
 *
 * 本地只保存「写作台产生的内容」：新建的草稿/文章，以及被改动、删除过的仓库文章。
 * 没改过的仓库文章每次都从构建数据读取，保证读者总能看到最新版本。
 */
import { computed, ref } from 'vue'
import { countWords, excerpt, plainText, readingMinutes } from '@jwz/content/text'
import { articles as staticArticles } from '../generated/articles.js'
import { serverFeaturesEnabled } from '../config/server.js'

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

/** 仓库文章的本地记录是否需要保留（即本地有改动或状态变化）。 */
function isLocalOverride(record, fresh) {
  if (record.status !== 'published') return true
  if (!fresh) return record.modified === true
  if (sameContent(record.content, fresh.content)) return false
  // 旧版本会把所有仓库文章原样缓存；只有在写作台里保存过（时间不是零点）的才算本地修改
  return record.modified === true || !String(record.updatedAt || '').endsWith('T00:00:00.000Z')
}

/** 合并构建数据与本地记录：本地改动覆盖同名仓库文章，其余仓库文章始终使用最新构建结果。 */
export function mergeRecords(stored, statics) {
  const staticById = new Map(statics.map(record => [record.id, record]))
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
  const merged = statics.map(record => overrides.get(record.id) || record)
  for (const [id, record] of overrides) if (!staticById.has(id)) merged.push(record)
  return [...merged, ...local]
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

export const managedArticleRecords = ref(serverFeaturesEnabled ? mergeRecords(readStored(), staticRecords) : [])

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
