<template>
  <RouterLink :to="`/articles/${article.slug}`" class="article-card" :class="{ 'has-cover': article.cover }">
    <div class="article-card-body">
      <div class="article-card-meta">
        <TypeBadge :type="article.type" />
        <time :datetime="article.date">{{ formatDate(article.date) }}</time>
        <span v-if="article.updated && article.updated !== article.date" class="article-card-updated">
          更新于 {{ formatDate(article.updated) }}
        </span>
        <span class="article-card-reading">{{ readingInfo(article) }}</span>
      </div>

      <component :is="`h${headingLevel}`" class="article-card-title">
        <HighlightText :text="article.title" :terms="terms" />
      </component>
      <p class="article-card-summary"><HighlightText :text="article.summary" :terms="terms" /></p>

      <ul class="article-card-tags" aria-label="标签">
        <li v-for="tag in article.tags" :key="tag" :class="{ 'is-current': tag === currentTag }">
          # <HighlightText :text="tag" :terms="terms" />
        </li>
      </ul>
    </div>

    <div v-if="article.cover" class="article-card-media">
      <img
        :src="assetUrl(article.cover)"
        alt=""
        loading="lazy"
        decoding="async"
        :style="{ objectPosition: article.coverPosition || 'center' }"
      />
    </div>

    <AppIcon class="article-card-arrow" name="arrow-up-right" :size="16" />
  </RouterLink>
</template>

<script setup>
import AppIcon from '../AppIcon.vue'
import HighlightText from '../HighlightText.vue'
import TypeBadge from '../TypeBadge.vue'
import { assetUrl } from '../../utils/assets.js'
import { formatDate, readingInfo } from '../../utils/format.js'

defineProps({
  article: { type: Object, required: true },
  terms: { type: Array, default: () => [] },
  currentTag: { type: String, default: '' },
  headingLevel: { type: Number, default: 2 }
})
</script>

<style scoped>
.article-card {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 28px;
  align-items: center;
  padding: 26px 0;
  color: inherit;
  border-bottom: 1px solid var(--border-subtle);
}

.article-card.has-cover {
  grid-template-columns: minmax(0, 1fr) 208px;
}

.article-card:hover {
  color: inherit;
}

/* 悬停时左侧亮起的金线 */
.article-card::before {
  position: absolute;
  top: 26px;
  bottom: 26px;
  left: -15px;
  width: 2px;
  content: '';
  background: linear-gradient(to bottom, var(--accent), transparent);
  border-radius: 1px;
  transform: scaleY(0);
  transform-origin: top;
  transition: transform 0.5s var(--ease-out-expo);
}

.article-card:hover::before {
  transform: scaleY(1);
}

.article-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: center;
  margin-bottom: 12px;
  font: 0.72rem/1.5 var(--font-mono);
  color: var(--text-muted);
}

.article-card-updated,
.article-card-reading {
  position: relative;
  padding-left: 12px;
}

.article-card-updated::before,
.article-card-reading::before {
  position: absolute;
  top: 50%;
  left: 0;
  width: 3px;
  height: 3px;
  content: '';
  background: currentcolor;
  border-radius: 50%;
  transform: translateY(-50%);
}

.article-card-title {
  margin-bottom: 8px;
  padding-right: 28px;
  font-size: 1.28rem;
  line-height: 1.45;
  letter-spacing: -0.01em;
  transition: color var(--transition-fast);
}

.article-card:hover .article-card-title {
  color: var(--accent);
}

.article-card-summary {
  display: -webkit-box;
  margin-bottom: 14px;
  overflow: hidden;
  font-size: 0.88rem;
  line-height: 1.8;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.article-card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 0.74rem;
  color: var(--text-muted);
}

.article-card-tags li.is-current {
  color: var(--accent);
}

.article-card-media {
  position: relative;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: var(--bg-elevated);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  transition:
    transform 0.5s var(--ease-out-expo),
    box-shadow 0.5s var(--ease-out-expo),
    border-color var(--transition-normal);
}

.article-card:hover .article-card-media {
  border-color: var(--accent-border);
  box-shadow: var(--shadow-md);
  transform: translateY(-3px);
}

.article-card-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: var(--thumb-filter);
  transition:
    transform 0.6s var(--ease-out),
    filter 0.4s ease;
}

.article-card:hover .article-card-media img {
  filter: none;
  transform: scale(1.04);
}

.article-card-arrow {
  position: absolute;
  top: 28px;
  right: 0;
  color: var(--text-muted);
  opacity: 0;
  transition:
    opacity var(--transition-fast),
    transform var(--transition-fast);
}

.article-card.has-cover .article-card-arrow {
  display: none;
}

.article-card:hover .article-card-arrow {
  color: var(--accent);
  opacity: 1;
  transform: translate(2px, -2px);
}

@media (width <= 640px) {
  .article-card,
  .article-card.has-cover {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    padding: 22px 0;
  }

  .article-card-media {
    grid-row: 1;
    aspect-ratio: 16 / 8;
  }

  .article-card-title {
    padding-right: 0;
    font-size: 1.15rem;
  }

  .article-card-arrow {
    display: none;
  }

  .article-card::before {
    display: none;
  }
}
</style>
