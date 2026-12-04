<template>
  <nav v-if="older || newer" v-reveal class="article-pager" aria-label="相邻文章">
    <RouterLink
      v-if="older"
      v-spotlight
      :to="`/articles/${older.slug}`"
      class="pager-card pager-card--older"
      rel="prev"
    >
      <span class="pager-label"><AppIcon name="arrow-left" :size="14" />上一篇</span>
      <span class="pager-title">{{ older.title }}</span>
      <span class="pager-date">{{ formatDate(older.date) }}</span>
    </RouterLink>
    <span v-else class="pager-card pager-card--empty">已经是最早的一篇</span>

    <RouterLink
      v-if="newer"
      v-spotlight
      :to="`/articles/${newer.slug}`"
      class="pager-card pager-card--newer"
      rel="next"
    >
      <span class="pager-label">下一篇<AppIcon name="arrow-right" :size="14" /></span>
      <span class="pager-title">{{ newer.title }}</span>
      <span class="pager-date">{{ formatDate(newer.date) }}</span>
    </RouterLink>
    <span v-else class="pager-card pager-card--empty">已经是最新的一篇</span>
  </nav>
</template>

<script setup>
import AppIcon from '../AppIcon.vue'
import { formatDate } from '../../utils/format.js'

defineProps({
  /** 发布时间更早的一篇 */
  older: { type: Object, default: null },
  /** 发布时间更晚的一篇 */
  newer: { type: Object, default: null }
})
</script>

<style scoped>
.article-pager {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.pager-card {
  position: relative;
  display: grid;
  gap: 8px;
  align-content: start;
  min-width: 0;
  padding: 18px 20px;
  color: inherit;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  transition:
    border-color var(--transition-fast),
    background-color var(--transition-fast),
    box-shadow var(--transition-lift),
    transform var(--transition-lift);
}

a.pager-card:hover {
  color: inherit;
  background: var(--bg-surface-hover);
  border-color: var(--accent-border);
  box-shadow: var(--shadow-sm);
  transform: translateY(-3px);
}

.pager-label svg {
  transition: transform 0.35s var(--ease-out-expo);
}

.pager-card--older:hover .pager-label svg {
  transform: translateX(-3px);
}

.pager-card--newer:hover .pager-label svg {
  transform: translateX(3px);
}

.pager-card--newer {
  text-align: right;
}

.pager-label {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font: 0.7rem var(--font-mono);
  color: var(--text-muted);
  letter-spacing: 0.08em;
}

.pager-card--newer .pager-label {
  justify-content: flex-end;
}

.pager-title {
  font-family: var(--font-serif);
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.5;
  color: var(--text-primary);
  overflow-wrap: anywhere;
  transition: color var(--transition-fast);
}

a.pager-card:hover .pager-title {
  color: var(--accent);
}

.pager-date {
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
}

.pager-card--empty {
  place-content: center;
  font-size: 0.82rem;
  color: var(--text-muted);
  text-align: center;
  background: transparent;
  border-style: dashed;
}

@media (width <= 560px) {
  .article-pager {
    grid-template-columns: 1fr;
  }

  .pager-card--newer {
    text-align: left;
  }

  .pager-card--newer .pager-label {
    justify-content: flex-start;
  }

  .pager-card--empty {
    display: none;
  }
}
</style>
