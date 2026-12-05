<template>
  <div v-if="article" class="article-page page">
    <Teleport to="body">
      <div
        v-if="!hasToc"
        class="reading-progress"
        role="progressbar"
        aria-label="阅读进度"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(progress)"
        :style="{ transform: `scaleX(${progress / 100})` }"
      ></div>
    </Teleport>

    <div class="container">
      <div class="article-layout" :class="{ 'has-toc': hasToc }">
        <RouterLink :to="backTo" class="back-link">
          <AppIcon name="arrow-left" :size="14" />
          返回文章列表
        </RouterLink>

        <article class="article-main">
          <header class="article-header">
            <div class="article-header__meta">
              <TypeBadge :type="article.type" />
              <span>
                发布于 <time :datetime="article.date">{{ formatDate(article.date) }}</time>
              </span>
              <span v-if="article.updated && article.updated !== article.date">
                更新于 <time :datetime="article.updated">{{ formatDate(article.updated) }}</time>
              </span>
              <span>{{ readingInfo(article) }}</span>
            </div>
            <h1 class="article-title">{{ article.title }}</h1>
            <p v-if="article.summary" class="article-summary">{{ article.summary }}</p>
            <ul class="article-tags" aria-label="标签">
              <li v-for="tag in article.tags" :key="tag">
                <RouterLink class="tag" :to="{ path: '/articles', query: { tag } }" :title="`查看「${tag}」标签下的文章`">
                  # {{ tag }}
                </RouterLink>
              </li>
            </ul>
          </header>

          <ArticleToc v-if="hasToc" class="toc-inline-wrap" variant="inline" :headings="headings" :active-id="activeId" />
          <ArticleBody ref="body" :html="rendered.html" />
        </article>

        <ArticleToc
          v-if="hasToc"
          class="article-layout__toc"
          :headings="headings"
          :active-id="activeId"
          :progress="progress"
        />

        <div class="article-after">
          <p v-reveal class="article-end" aria-hidden="true"><span>END</span></p>
          <ArticleActions v-reveal :slug="article.slug" :title="article.title" :summary="article.summary" />
          <ArticlePager :older="older" :newer="newer" />
          <RelatedArticles :articles="related" />
          <CommentSection v-if="serverFeaturesEnabled" :slug="article.slug" />
        </div>
      </div>
    </div>
  </div>

  <div v-else class="page">
    <div class="container article-missing">
      <p class="eyebrow">ARTICLE NOT FOUND</p>
      <h1>这篇文章不存在</h1>
      <p>它可能已经被移除，或者链接地址有误。</p>
      <RouterLink to="/articles" class="btn btn--primary">浏览全部文章</RouterLink>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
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

const related = computed(() => {
  const current = article.value
  if (!current) return []
  return articles.value
    .filter(item => item.slug !== current.slug)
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
// 只有一两个小标题时目录意义不大，改用顶部进度条
const hasToc = computed(() => headings.value.length >= 2)

const body = ref(null)
const { progress, activeId } = useReadingProgress(() => body.value?.root, headings)

// 从筛选后的列表进入时，返回按钮回到原来的筛选和页码
const backTo = computed(() => {
  const back = router.options.history.state?.back
  return typeof back === 'string' && /^\/articles(?:\?|$)/.test(back) ? back : '/articles'
})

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
  padding-top: clamp(28px, 5vw, 48px);
}

/* 有目录时：左侧目录 + 右侧正文；标题、正文与文末区域共用正文列 */
.article-layout {
  display: grid;
  grid-template-columns: minmax(0, 720px);
  justify-content: center;
}

.article-layout.has-toc {
  grid-template-columns: 196px minmax(0, 700px);
  column-gap: 56px;
}

.article-layout.has-toc > :not(.article-layout__toc) {
  grid-column: 2;
}

.article-layout__toc {
  grid-row: 2 / span 2;
  grid-column: 1;
  align-self: start;
}

.back-link {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  justify-self: start;
  margin-bottom: 28px;
  font-size: 0.84rem;
  color: var(--text-muted);
}

.back-link:hover {
  color: var(--accent);
}

.article-header {
  margin-bottom: 40px;
  padding-bottom: 32px;
  border-bottom: 1px solid var(--border-subtle);
}

.article-header__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  align-items: center;
  margin-bottom: 18px;
  font: 0.76rem/1.6 var(--font-mono);
  color: var(--text-muted);
}

.article-title {
  margin-bottom: 18px;
  font-size: clamp(1.9rem, 4vw, 2.6rem);
  font-weight: 700;
  line-height: 1.28;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}

.article-summary {
  margin-bottom: 20px;
  padding-left: 16px;
  font-size: 0.95rem;
  line-height: 1.85;
  border-left: 2px solid var(--quote-border);
}

.article-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.toc-inline-wrap {
  display: none;
}

.article-after {
  display: grid;
  gap: 40px;
  margin-top: 56px;
}

.article-end {
  display: flex;
  gap: 16px;
  align-items: center;
  margin: 0;
  font: 0.66rem/1 var(--font-mono);
  color: var(--text-muted);
  letter-spacing: 0.3em;
}

.article-end::before,
.article-end::after {
  flex: 1;
  height: 1px;
  content: '';
  background: var(--border-subtle);
}

.article-missing {
  max-width: 560px;
  padding-block: 40px;
  text-align: center;
}

.article-missing h1 {
  margin: 16px 0 12px;
}

.article-missing p:not(.eyebrow) {
  margin-bottom: 28px;
}

@media (width <= 1024px) {
  .article-layout.has-toc {
    grid-template-columns: minmax(0, 720px);
  }

  .article-layout.has-toc > :not(.article-layout__toc) {
    grid-column: 1;
  }

  .article-layout__toc {
    display: none;
  }

  .toc-inline-wrap {
    display: block;
  }
}

@media (width <= 640px) {
  .article-header {
    margin-bottom: 28px;
    padding-bottom: 24px;
  }

  .article-after {
    gap: 32px;
    margin-top: 44px;
  }
}
</style>

<style>
.reading-progress {
  position: fixed;
  top: var(--nav-height);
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
