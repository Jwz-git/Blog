<template>
  <section v-if="articles.length" v-reveal class="related" aria-labelledby="related-title">
    <h2 id="related-title" class="related__title">相关文章</h2>
    <ul class="related__list">
      <li v-for="item in articles" :key="item.slug">
        <RouterLink :to="`/articles/${item.slug}`">
          <span class="related__name">{{ item.title }}</span>
          <span class="related__meta">
            <TypeBadge :type="item.type" />
            <time :datetime="item.date">{{ formatDate(item.date) }}</time>
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<script setup>
import TypeBadge from '../TypeBadge.vue'
import { formatDate } from '../../utils/format.js'

defineProps({ articles: { type: Array, required: true } })
</script>

<style scoped>
.related__title {
  margin-bottom: 14px;
  font: 500 0.68rem/1 var(--font-mono);
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.18em;
}

.related__list {
  border-top: 1px solid var(--border-subtle);
}

.related__list a {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  padding: 14px 2px;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-subtle);
}

.related__list a:hover {
  color: var(--accent);
}

.related__name {
  min-width: 0;
  font-size: 0.95rem;
  overflow-wrap: anywhere;
}

.related__meta {
  display: flex;
  flex: 0 0 auto;
  gap: 10px;
  align-items: center;
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
}

@media (width <= 480px) {
  .related__list a {
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
  }
}
</style>
