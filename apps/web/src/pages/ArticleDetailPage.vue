<template>
  <div v-if="article" class="article-page">
    <Teleport to="body">
      <div
        class="reading-progress"
        role="progressbar"
        aria-label="阅读进度"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(progress)"
        :style="{ transform: `scaleX(${progress / 100})` }"
      ></div>
    </Teleport>

    <div class="article-layout">
      <article class="article-main">
        <header class="article-header">
          <h1 class="article-title">{{ article.title }}</h1>
          <p class="article-meta">
            <TypeBadge :type="article.type" />
            <time :datetime="article.date">{{ formatDate(article.date) }}</time>
            <span v-if="article.updated && article.updated !== article.date">
              更新于 <time :datetime="article.updated">{{ formatDate(article.updated) }}</time>
            </span>
            <span>{{ readingInfo(article) }}</span>
            <RouterLink v-if="article.series" class="article-meta__series" :to="{ path: '/articles', query: { series: article.series } }">
              系列 · {{ article.series }}
            </RouterLink>
          </p>
        </header>

        <ArticleToc v-if="hasToc" class="article-toc-inline" variant="inline" :headings="headings" :active-id="activeId" />
        <ArticleBody ref="body" :html="rendered.html" />

        <footer class="article-footer">
          <ul v-if="article.tags.length" class="article-tags" aria-label="标签">
            <li v-for="tag in article.tags" :key="tag">
              <RouterLink class="tag" :to="{ path: '/articles', query: { tag } }" :title="`查看「${tag}」标签下的文章`">
                # {{ tag }}
              </RouterLink>
            </li>
          </ul>
          <ArticleActions :slug="article.slug" :title="article.title" :summary="article.summary" />
        </footer>
      </article>

      <ArticleToc v-if="hasToc" class="article-toc" :headings="headings" :active-id="activeId" :progress="progress" />

      <div class="article-after">
        <ArticlePager :older="older" :newer="newer" />
        <RelatedArticles :articles="related" />
        <CommentSection v-if="serverFeaturesEnabled" :slug="article.slug" />
      </div>
    </div>
  </div>

  <div v-else class="page">
    <div class="container article-missing">
      <h1>这篇文章不存在</h1>
      <p>它可能已经被移除，或者链接地址有误。</p>
      <RouterLink to="/articles" class="btn btn--primary">浏览全部文章</RouterLink>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import TypeBadge from '../components/TypeBadge.vue'
import ArticleBody from '../components/article/ArticleBody.vue'
import ArticleToc from '../components/article/ArticleToc.vue'
import ArticleActions from '../components/article/ArticleActions.vue'
import ArticlePager from '../components/article/ArticlePager.vue'
import RelatedArticles from '../components/article/RelatedArticles.vue'
import CommentSection from '../components/comments/CommentSection.vue'
import { useArticleImages } from '../composables/useArticleImages.js'
import { publishedArticles } from '../composables/useManagedArticles.js'
import { useMarkdown } from '../composables/useMarkdown.js'
import { useReadingProgress } from '../composables/useReadingProgress.js'
import { serverFeaturesEnabled } from '../config/server.js'
import { formatDate, readingInfo } from '../utils/format.js'

const props = defineProps({ slug: { type: String, required: true } })
const router = useRouter()

const articles = publishedArticles
const index = computed(() => articles.value.findIndex(item => item.slug === props.slug))
const article = computed(() => articles.value[index.value] || null)
// 列表按发布时间从新到旧排列
const newer = computed(() => (index.value > 0 ? articles.value[index.value - 1] : null))
const older = computed(() => (index.value >= 0 ? articles.value[index.value + 1] || null : null))

// 相关文章：同系列、同标签的文章，已经出现在上一篇/下一篇里的不再重复
const related = computed(() => {
  const current = article.value
  if (!current) return []
  const shown = new Set([current.slug, older.value?.slug, newer.value?.slug])
  return articles.value
    .filter(item => !shown.has(item.slug))
    .map(item => ({
      item,
      score:
        item.tags.filter(tag => current.tags.includes(tag)).length +
        (item.series && item.series === current.series ? 3 : 0)
    }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.date.localeCompare(a.item.date))
    .slice(0, 3)
    .map(entry => entry.item)
})

const rendered = useMarkdown(() => article.value?.markdown, useArticleImages(article))
const headings = computed(() => rendered.value.headings)
// 只有一两个小标题时目录意义不大
const hasToc = computed(() => headings.value.length >= 3)

const body = ref(null)
const { progress, activeId } = useReadingProgress(() => body.value?.root, headings)

// ← / → 切换上一篇、下一篇；只在没有聚焦任何控件时生效，避免打断输入和滚动代码块
function onKeydown(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (event.target !== document.body || document.body.classList.contains('is-locked')) return
  const target = event.key === 'ArrowLeft' ? older.value : event.key === 'ArrowRight' ? newer.value : null
  if (target) router.push(`/articles/${target.slug}`)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.article-page {
  padding: clamp(36px, 6vw, 72px) 0 clamp(64px, 9vw, 104px);
}

/*
 * 正文始终居中；宽屏时目录放在右侧留白里，不挤占正文。
 * 两侧的 1fr 列保证正文列在页面正中。
 */
.article-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, var(--reading-width)) minmax(0, 1fr);
  padding: 0 24px;
}

.article-layout > * {
  grid-column: 2;
}

.article-layout > .article-toc {
  grid-row: 1 / span 2;
  grid-column: 3;
  align-self: start;
  width: min(220px, 100% - 56px);
  margin-left: 56px;
}

.article-header {
  margin-bottom: clamp(32px, 5vw, 48px);
}

.article-title {
  margin-bottom: 18px;
  font-size: clamp(1.85rem, 4vw, 2.5rem);
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: -0.015em;
  overflow-wrap: anywhere;
}

.article-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  margin: 0;
  font-size: 0.84rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.article-meta__series:hover {
  color: var(--accent);
}

.article-footer {
  display: grid;
  gap: 24px;
  margin-top: 56px;
  padding-top: 28px;
  border-top: 1px solid var(--border-subtle);
}

.article-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.article-after {
  display: grid;
  gap: 48px;
  margin-top: 48px;
}

.article-missing {
  max-width: 560px;
  padding-block: 40px;
  text-align: center;
}

.article-missing h1 {
  margin-bottom: 12px;
}

.article-missing p {
  margin-bottom: 28px;
}

@media (width < 1180px) {
  .article-layout > .article-toc {
    display: none;
  }
}

@media (width >= 1180px) {
  .article-toc-inline {
    display: none;
  }
}

@media (width <= 640px) {
  .article-layout {
    padding: 0 20px;
  }

  .article-footer {
    margin-top: 44px;
  }

  .article-after {
    gap: 40px;
    margin-top: 40px;
  }
}
</style>

<style>
/* 顶部的阅读进度条，贴着视口上沿，导航栏隐藏时也能看到 */
.reading-progress {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--z-progress);
  width: 100%;
  height: 2px;
  pointer-events: none;
  background: var(--reading-progress);
  transform-origin: left center;
  transition: transform 0.1s linear;
}
</style>
