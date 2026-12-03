<template>
  <ul class="social-links" :class="`social-links--${variant}`">
    <li v-for="link in links" :key="link.url">
      <a
        :href="link.url"
        :target="link.external ? '_blank' : undefined"
        :rel="link.external ? 'noopener noreferrer' : undefined"
        :aria-label="variant === 'icons' ? link.label : undefined"
        :title="variant === 'icons' ? link.label : undefined"
      >
        <AppIcon :name="link.icon" :size="variant === 'icons' ? 17 : 16" />
        <span v-if="variant !== 'icons'">{{ link.label }}</span>
        <AppIcon v-if="variant === 'list'" class="social-links__arrow" name="arrow-up-right" :size="14" />
      </a>
    </li>
  </ul>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { rssUrl, socialLinks } from '../config/site.js'

const props = defineProps({
  /** icons：只显示图标；buttons：图标 + 文字的按钮；list：带箭头的竖排列表 */
  variant: { type: String, default: 'buttons' },
  withRss: { type: Boolean, default: false }
})

const links = computed(() => [
  ...socialLinks.map(link => ({ ...link, external: true })),
  ...(props.withRss ? [{ label: 'RSS 订阅', icon: 'rss', url: rssUrl, external: false }] : [])
])
</script>

<style scoped>
.social-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.social-links a {
  display: inline-flex;
  gap: 9px;
  align-items: center;
  color: var(--text-secondary);
}

.social-links a:hover {
  color: var(--accent);
}

/* 图标 */
.social-links--icons {
  gap: 6px;
}

.social-links--icons a {
  justify-content: center;
  width: 36px;
  height: 36px;
  color: var(--text-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 50%;
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast);
}

.social-links--icons a:hover {
  border-color: var(--accent-border);
}

/* 按钮 */
.social-links--buttons a {
  min-height: 44px;
  padding: 10px 18px;
  font-size: 0.9rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast),
    background-color var(--transition-fast);
}

.social-links--buttons a:hover {
  background: var(--bg-surface-hover);
  border-color: var(--border-primary);
}

/* 列表 */
.social-links--list {
  flex-direction: column;
  gap: 10px;
  min-width: 150px;
}

.social-links--list a {
  width: 100%;
  padding-bottom: 8px;
  font-size: 0.82rem;
  border-bottom: 1px solid var(--border-primary);
}

.social-links--list a:hover {
  border-color: var(--accent);
}

.social-links__arrow {
  margin-left: auto;
}
</style>
