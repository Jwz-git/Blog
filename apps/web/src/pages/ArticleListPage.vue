<template>
  <div class="page">
    <div class="container">
      <PageHeader title="文章" />

      <section class="list-tools" aria-label="搜索与筛选">
        <div class="search">
          <AppIcon class="search__icon" name="search" :size="16" />
          <label class="visually-hidden" for="article-search">搜索文章</label>
          <input
            id="article-search"
            ref="searchInput"
            v-model="search"
            type="search"
            placeholder="搜索标题、标签或正文…"
            enterkeyhint="search"
            autocomplete="off"
            @keydown.esc="search = ''"
          />
          <kbd v-if="!search" class="search__key" aria-hidden="true">/</kbd>
          <button v-else type="button" class="search__clear" aria-label="清空搜索" @click="clearSearch">
            <AppIcon name="close" :size="14" />
          </button>
        </div>

        <div class="filters">
          <div class="filter-row" role="group" aria-labelledby="filter-type">
            <span id="filter-type" class="filter-label">分类</span>
            <div class="filter-options">
              <button
                v-for="option in visibleTypes"
                :key="option.value"
                type="button"
                class="chip"
                :aria-pressed="filters.type === option.value"
                @click="toggle('type', option.value)"
              >
                {{ option.value }}<span class="chip__count">{{ option.count }}</span>
              </button>
            </div>
          </div>

          <div class="filter-row" role="group" aria-labelledby="filter-year">
            <span id="filter-year" class="filter-label">年份</span>
            <div class="filter-options">
              <button
                v-for="option in years"
                :key="option.value"
                type="button"
                class="chip"
                :aria-pressed="filters.year === option.value"
                @click="toggle('year', option.value)"
              >
                {{ option.value }}<span class="chip__count">{{ option.count }}</span>
              </button>
            </div>
          </div>

          <div class="filter-row" role="group" aria-labelledby="filter-tag">
            <span id="filter-tag" class="filter-label">标签</span>
            <div class="filter-options" :class="{ 'is-expanded': showAllTags }">
              <button
                v-for="option in visibleTags"
                :key="option.value"
                type="button"
                class="chip"
                :aria-pressed="filters.tag === option.value"
                @click="toggle('tag', option.value)"
              >
                # {{ option.value }}<span class="chip__count">{{ option.count }}</span>
              </button>
              <button
                v-if="tags.length > TAG_LIMIT"
                type="button"
                class="chip chip--more"
                :aria-expanded="showAllTags"
                @click="showAllTags = !showAllTags"
              >
                {{ showAllTags ? '收起' : `更多标签 +${tags.length - TAG_LIMIT}` }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <div ref="resultsTop" class="list-status">
        <p aria-live="polite">
          <template v-if="hasFilters">
            找到 <strong>{{ filtered.length }}</strong> 篇文章
          </template>
          <template v-else>
            共 <strong>{{ filtered.length }}</strong> 篇文章
          </template>
          <span v-if="totalPages > 1" class="list-status__page">· 第 {{ page }} / {{ totalPages }} 页</span>
        </p>
        <ul v-if="activeFilters.length" class="active-filters" aria-label="当前筛选条件">
          <li v-for="item in activeFilters" :key="item.key">
            <button type="button" :aria-label="`移除筛选：${item.label}`" @click="item.key === 'q' ? clearSearch() : clear(item.key)">
              {{ item.label }}
              <AppIcon name="close" :size="12" />
            </button>
          </li>
          <li>
            <button type="button" class="active-filters__reset" @click="clearAll">清除全部</button>
          </li>
        </ul>
      </div>

      <div v-if="paged.length" class="article-groups">
        <section v-for="group in groups" :key="group.year" class="article-group" :aria-labelledby="`year-${group.year}`">
          <h2 :id="`year-${group.year}`" v-reveal class="article-group__year">
            <span>{{ group.year }}</span>
            <small>{{ group.total }} 篇</small>
          </h2>
          <ol class="article-list">
            <li v-for="article in group.items" :key="article.slug" v-reveal>
              <ArticleListItem :article="article" :terms="terms" :current-tag="filters.tag" :heading-level="3" />
            </li>
          </ol>
        </section>
      </div>

      <div v-else class="empty-state">
        <AppIcon name="search" :size="28" />
        <p class="empty-state__title">没有找到匹配的文章</p>
        <p class="empty-state__hint">
          换个关键词试试，或者
          <button type="button" @click="clearAll">清除全部筛选</button>
        </p>
      </div>

      <nav v-if="totalPages > 1" class="pagination" aria-label="分页">
        <button type="button" class="pagination__step" :disabled="page === 1" @click="go(page - 1)">
          <AppIcon name="chevron-left" :size="16" />
          <span>上一页</span>
        </button>
        <ol class="pagination__pages">
          <li v-for="item in pages" :key="item.key">
            <span v-if="item.gap" class="pagination__gap" aria-hidden="true">…</span>
            <button
              v-else
              type="button"
              class="pagination__page"
              :aria-current="item.page === page ? 'page' : undefined"
              :aria-label="`第 ${item.page} 页`"
              @click="go(item.page)"
            >
              {{ item.page }}
            </button>
          </li>
        </ol>
        <button type="button" class="pagination__step" :disabled="page === totalPages" @click="go(page + 1)">
          <span>下一页</span>
          <AppIcon name="chevron-right" :size="16" />
        </button>
      </nav>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import PageHeader from '../components/PageHeader.vue'
import ArticleListItem from '../components/article/ArticleListItem.vue'
import { publishedArticles } from '../composables/useManagedArticles.js'
import { useArticleFilters } from '../composables/useArticleFilters.js'

const TAG_LIMIT = 12

const {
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
} = useArticleFilters(publishedArticles)

const searchInput = ref(null)
const resultsTop = ref(null)
const showAllTags = ref(false)

// 没有文章的分类不显示（除非正好是当前的筛选条件）
const visibleTypes = computed(() => types.value.filter(option => option.count > 0 || option.value === filters.value.type))

const visibleTags = computed(() => {
  if (showAllTags.value || tags.value.length <= TAG_LIMIT) return tags.value
  const visible = tags.value.slice(0, TAG_LIMIT)
  // 当前选中的标签即使排在后面也要显示出来
  const active = tags.value.find(tag => tag.value === filters.value.tag)
  return active && !visible.includes(active) ? [...visible, active] : visible
})

const activeFilters = computed(() =>
  [
    filters.value.q && { key: 'q', label: `搜索：${filters.value.q}` },
    filters.value.type && { key: 'type', label: `分类：${filters.value.type}` },
    filters.value.year && { key: 'year', label: `年份：${filters.value.year}` },
    filters.value.tag && { key: 'tag', label: `标签：${filters.value.tag}` },
    filters.value.series && { key: 'series', label: `系列：${filters.value.series}` }
  ].filter(Boolean)
)

// 当前页的文章按年份分组；年份旁边显示筛选结果里这一年一共有几篇
const groups = computed(() => {
  const totals = new Map()
  for (const article of filtered.value) {
    const year = article.date.slice(0, 4)
    totals.set(year, (totals.get(year) || 0) + 1)
  }
  const result = []
  for (const article of paged.value) {
    const year = article.date.slice(0, 4)
    const last = result.at(-1)
    if (last?.year === year) last.items.push(article)
    else result.push({ year, total: totals.get(year), items: [article] })
  }
  return result
})

const clearSearch = () => {
  search.value = ''
  searchInput.value?.focus()
}

async function go(target) {
  await goToPage(target)
  await nextTick()
  resultsTop.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// 按 / 快速聚焦搜索框
function onKeydown(event) {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
  event.preventDefault()
  searchInput.value?.focus()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.list-tools {
  display: grid;
  gap: 18px;
  margin-bottom: 28px;
}

/* 搜索框 */
.search {
  position: relative;
  max-width: 560px;
}

.search input {
  width: 100%;
  height: 48px;
  padding: 0 44px;
  font-size: 0.95rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
  appearance: none;
}

.search input::placeholder {
  color: var(--text-muted);
}

.search input::-webkit-search-cancel-button {
  display: none;
}

.search input:focus {
  border-color: var(--accent-border);
  outline: none;
  box-shadow: 0 0 0 3px var(--accent-muted);
}

.search__icon {
  position: absolute;
  top: 50%;
  left: 16px;
  color: var(--text-muted);
  pointer-events: none;
  transform: translateY(-50%);
}

.search__key,
.search__clear {
  position: absolute;
  top: 50%;
  right: 12px;
  transform: translateY(-50%);
}

.search__key {
  padding: 1px 7px;
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-xs);
}

.search__clear {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  color: var(--text-muted);
  border-radius: 50%;
}

.search__clear:hover {
  color: var(--text-primary);
  background: var(--bg-elevated);
}

/* 筛选 */
.filters {
  display: grid;
  gap: 10px;
}

.filter-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
}

.filter-label {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.filter-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip--more {
  color: var(--text-muted);
  border-style: dashed;
}

/* 结果状态 */
/* 按年份分组：桌面端年份在左侧随滚动吸附，窄屏时变成分隔标题 */
.article-group {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  column-gap: 28px;
  border-bottom: 1px solid var(--border-subtle);
}

.article-group:last-child {
  border-bottom: 0;
}

.article-group__year {
  position: sticky;
  top: calc(var(--nav-height) + 20px);
  display: grid;
  gap: 8px;
  align-self: start;
  padding-top: 28px;
  font: 600 1.9rem/1 var(--font-serif);
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.article-group__year small {
  font: 0.68rem/1 var(--font-mono);
  color: var(--text-muted);
  letter-spacing: 0.08em;
}

.article-list > li:last-child :deep(.article-card) {
  border-bottom: 0;
}

.list-status {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  align-items: center;
  justify-content: space-between;
  padding: 14px 0;
  font-size: 0.85rem;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border-primary);
  scroll-margin-top: calc(var(--nav-height) + 16px);
}

.list-status p {
  margin: 0;
  color: inherit;
}

.list-status strong {
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.list-status__page {
  margin-left: 4px;
}

.active-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.active-filters button {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 3px 10px;
  font-size: 0.78rem;
  color: var(--accent);
  background: var(--accent-muted);
  border-radius: var(--radius-pill);
}

.active-filters button:hover {
  color: var(--accent-hover);
}

.active-filters .active-filters__reset {
  color: var(--text-muted);
  background: transparent;
}

.active-filters .active-filters__reset:hover {
  color: var(--text-primary);
}

/* 空状态 */
.empty-state {
  display: grid;
  gap: 6px;
  justify-items: center;
  padding: 72px 0;
  color: var(--text-muted);
  text-align: center;
}

.empty-state__title {
  margin: 10px 0 0;
  font-size: 1rem;
  color: var(--text-secondary);
}

.empty-state__hint {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.empty-state__hint button {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* 分页 */
.pagination {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: center;
  margin-top: 40px;
}

.pagination__pages {
  display: flex;
  gap: 4px;
}

.pagination__step,
.pagination__page {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  height: 38px;
  padding: 0 12px;
  font-size: 0.85rem;
  color: var(--text-secondary);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-pill);
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast),
    background-color var(--transition-fast);
}

.pagination__page {
  padding: 0;
  font-family: var(--font-mono);
}

.pagination__step:hover:not(:disabled),
.pagination__page:hover {
  color: var(--text-primary);
  border-color: var(--border-primary);
}

.pagination__step:disabled {
  opacity: 0.4;
}

.pagination__page[aria-current='page'] {
  color: var(--accent-contrast);
  background: var(--accent);
  border-color: var(--accent);
}

.pagination__gap {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 38px;
  color: var(--text-muted);
}

@media (width <= 768px) {
  .article-group {
    grid-template-columns: minmax(0, 1fr);
  }

  .article-group__year {
    position: static;
    display: flex;
    gap: 14px;
    align-items: center;
    padding-top: 26px;
    font-size: 1.45rem;
  }

  .article-group__year::after {
    flex: 1;
    order: 1;
    height: 1px;
    content: '';
    background: var(--border-subtle);
  }

  .article-group__year small {
    order: 2;
  }
}

@media (width <= 640px) {
  .filter-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  /* 窄屏时筛选项横向滚动，避免占据太多纵向空间 */
  .filter-options:not(.is-expanded) {
    flex-wrap: nowrap;
    margin-inline: -20px;
    padding: 2px 20px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .filter-options::-webkit-scrollbar {
    display: none;
  }

  .search__key {
    display: none;
  }

  .pagination__step span {
    display: none;
  }

  .pagination__step {
    padding: 0;
    width: 38px;
  }
}

@media (width <= 480px) {
  .filter-options:not(.is-expanded) {
    margin-inline: -16px;
    padding-inline: 16px;
  }
}
</style>
