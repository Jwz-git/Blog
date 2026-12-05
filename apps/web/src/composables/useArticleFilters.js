import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { articleTypes } from '../config/articleTypes.js'

export const PAGE_SIZE = 10
const FILTER_KEYS = ['q', 'type', 'year', 'tag', 'series']

const first = value => String((Array.isArray(value) ? value[0] : value) ?? '').trim()

/** 搜索词：按空白拆分，全部命中才算匹配。 */
export const searchTerms = query =>
  String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)

export function matchesArticle(article, { q = '', type = '', year = '', tag = '', series = '' } = {}) {
  if (type && article.type !== type) return false
  if (year && !article.date.startsWith(year)) return false
  if (tag && !article.tags.includes(tag)) return false
  if (series && article.series !== series) return false
  const terms = searchTerms(q)
  if (!terms.length) return true
  const haystack = [article.title, article.tags.join(' '), article.summary, article.searchText].join(' ').toLowerCase()
  return terms.every(term => haystack.includes(term))
}

/** 分页按钮：总页数较多时用省略号折叠，每一项都有稳定且唯一的 key。 */
export function pageItems(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => ({ key: index + 1, page: index + 1 }))
  const start = Math.max(2, Math.min(current - 1, total - 4))
  const end = Math.min(total - 1, Math.max(current + 1, 5))
  const items = [{ key: 1, page: 1 }]
  if (start > 2) items.push({ key: 'gap-start', gap: true })
  for (let page = start; page <= end; page += 1) items.push({ key: page, page })
  if (end < total - 1) items.push({ key: 'gap-end', gap: true })
  items.push({ key: total, page: total })
  return items
}

const facet = (articles, pick, compare, initialValues = []) => {
  const counts = new Map(initialValues.map(value => [value, 0]))
  for (const article of articles) {
    for (const value of [pick(article)].flat()) counts.set(value, (counts.get(value) || 0) + 1)
  }
  return [...counts].map(([value, count]) => ({ value, count })).sort(compare)
}

const byCountThenName = (a, b) => b.count - a.count || a.value.localeCompare(b.value, 'zh-CN')

/**
 * 文章列表的搜索、筛选与分页。状态全部保存在 URL 查询参数里，
 * 因此刷新、分享链接、浏览器前进后退都能还原同样的列表。
 */
export function useArticleFilters(articles) {
  const route = useRoute()
  const router = useRouter()

  const filters = computed(() => Object.fromEntries(FILTER_KEYS.map(key => [key, first(route.query[key])])))

  function setQuery(patch, { keepPage = false } = {}) {
    const query = { ...route.query, ...patch }
    if (!keepPage) delete query.page
    for (const key of Object.keys(query)) if (query[key] === '' || query[key] == null) delete query[key]
    return router.replace({ query })
  }

  // 输入框使用本地状态，保证中文输入法组字时不被打断
  const search = ref(filters.value.q)
  watch(
    () => filters.value.q,
    q => {
      if (q !== search.value.trim()) search.value = q
    }
  )
  watch(search, value => {
    if (value.trim() !== filters.value.q) setQuery({ q: value.trim() })
  })

  const toggle = (key, value) => setQuery({ [key]: filters.value[key] === value ? '' : value })
  const clear = key => setQuery({ [key]: '' })
  const clearAll = () => {
    search.value = ''
    return router.replace({ query: {} })
  }

  const filtered = computed(() => articles.value.filter(article => matchesArticle(article, filters.value)))
  const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
  const page = computed(() => Math.min(Math.max(1, Number.parseInt(first(route.query.page), 10) || 1), totalPages.value))
  const paged = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
  const pages = computed(() => pageItems(page.value, totalPages.value))
  const goToPage = target => setQuery({ page: target > 1 ? String(target) : '' }, { keepPage: true })

  const types = computed(() => facet(articles.value, article => article.type, byCountThenName, articleTypes))
  const years = computed(() =>
    facet(
      articles.value,
      article => article.date.slice(0, 4),
      (a, b) => b.value.localeCompare(a.value)
    )
  )
  const tags = computed(() => facet(articles.value, article => article.tags, byCountThenName))
  const hasFilters = computed(() => Object.values(filters.value).some(Boolean))
  const terms = computed(() => searchTerms(filters.value.q))

  return {
    filters,
    search,
    terms,
    filtered,
    paged,
    page,
    totalPages,
    pages,
    types,
    years,
    tags,
    hasFilters,
    toggle,
    clear,
    clearAll,
    goToPage
  }
}
