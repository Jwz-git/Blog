<template>
  <aside v-if="variant === 'sidebar'" class="toc-sidebar">
    <p class="toc-title">目录</p>
    <nav class="toc-nav" aria-label="文章目录" :style="{ '--toc-progress': `${roundedProgress}%` }">
      <a
        v-for="heading in headings"
        :key="heading.id"
        :href="`#${heading.id}`"
        class="toc-link"
        :class="{ 'is-active': heading.id === activeId }"
        :style="{ '--indent': indentOf(heading) }"
        :aria-current="heading.id === activeId ? 'location' : undefined"
        @click.prevent="jump(heading.id)"
      >
        {{ heading.text }}
      </a>
    </nav>
    <button type="button" class="toc-top" :class="{ 'is-visible': progress > 3 }" @click="toTop">
      <AppIcon name="arrow-up" :size="13" />
      回到顶部
    </button>
  </aside>

  <details v-else ref="details" class="toc-inline">
    <summary>
      <AppIcon name="list" :size="16" />
      <span class="toc-inline__label">目录</span>
      <span class="toc-inline__count">{{ headings.length }} 节</span>
      <AppIcon class="toc-inline__chevron" name="chevron-down" :size="16" />
    </summary>
    <nav class="toc-inline__nav" aria-label="文章目录">
      <a
        v-for="heading in headings"
        :key="heading.id"
        :href="`#${heading.id}`"
        :class="{ 'is-active': heading.id === activeId }"
        :style="{ '--indent': indentOf(heading) }"
        @click.prevent="jump(heading.id)"
      >
        {{ heading.text }}
      </a>
    </nav>
  </details>
</template>

<script setup>
import { computed, ref } from 'vue'
import AppIcon from '../AppIcon.vue'

const props = defineProps({
  headings: { type: Array, required: true },
  activeId: { type: String, default: '' },
  progress: { type: Number, default: 0 },
  /** sidebar：桌面端侧边栏；inline：窄屏时放在正文前的折叠目录 */
  variant: { type: String, default: 'sidebar' }
})

const details = ref(null)
const roundedProgress = computed(() => Math.round(props.progress * 10) / 10)
const minLevel = computed(() => Math.min(...props.headings.map(heading => heading.level)))
const indentOf = heading => Math.min(2, heading.level - minLevel.value)

const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
const toTop = () => window.scrollTo({ top: 0, behavior: smooth() })

function jump(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: smooth(), block: 'start' })
  if (details.value) details.value.open = false
}
</script>

<style scoped>
/* 桌面端：正文左侧的粘性目录，左边线同时显示阅读进度 */
.toc-sidebar {
  position: sticky;
  top: calc(var(--nav-height) + 24px);
  max-height: calc(100dvh - var(--nav-height) - 48px);
  padding: 4px 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.toc-title {
  margin-bottom: 12px;
  font: 500 0.68rem/1 var(--font-mono);
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.18em;
}

.toc-nav {
  position: relative;
  display: flex;
  flex-direction: column;
}

.toc-nav::before,
.toc-nav::after {
  position: absolute;
  top: 0;
  left: 0;
  width: 2px;
  pointer-events: none;
  content: '';
  border-radius: 1px;
}

.toc-nav::before {
  bottom: 0;
  background: var(--border-subtle);
}

.toc-nav::after {
  height: var(--toc-progress);
  background: var(--accent);
  transition: height 0.1s linear;
}

.toc-link {
  position: relative;
  z-index: 1;
  display: block;
  padding: 6px 0 6px calc(14px + var(--indent, 0) * 12px);
  overflow: hidden;
  font-size: 0.83rem;
  line-height: 1.5;
  color: var(--text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
  border-left: 2px solid transparent;
}

.toc-link:hover {
  color: var(--text-primary);
}

.toc-link.is-active {
  color: var(--accent);
  border-left-color: var(--accent);
}

.toc-top {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin: 18px 0 0 14px;
  font-size: 0.76rem;
  color: var(--text-muted);
  visibility: hidden;
  opacity: 0;
  transform: translateY(6px);
  transition:
    color var(--transition-fast),
    opacity 0.3s ease,
    transform 0.4s var(--ease-out-expo),
    visibility 0s linear 0.3s;
}

.toc-top.is-visible {
  visibility: visible;
  opacity: 1;
  transform: none;
  transition:
    color var(--transition-fast),
    opacity 0.3s ease,
    transform 0.4s var(--ease-out-expo);
}

.toc-top:hover {
  color: var(--accent);
}

/* 窄屏：可折叠的目录卡片 */
.toc-inline {
  margin-bottom: 32px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.toc-inline summary {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px 16px;
  font-size: 0.9rem;
  color: var(--text-secondary);
  list-style: none;
  cursor: pointer;
}

.toc-inline summary::-webkit-details-marker {
  display: none;
}

.toc-inline__label {
  color: var(--text-primary);
}

.toc-inline__count {
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
}

.toc-inline__chevron {
  margin-left: auto;
  transition: transform var(--transition-fast);
}

.toc-inline[open] .toc-inline__chevron {
  transform: rotate(180deg);
}

.toc-inline__nav {
  display: grid;
  padding: 4px 8px 12px;
  border-top: 1px solid var(--border-subtle);
}

.toc-inline__nav a {
  padding: 8px 8px 8px calc(8px + var(--indent, 0) * 14px);
  font-size: 0.88rem;
  color: var(--text-secondary);
  border-radius: var(--radius-sm);
}

.toc-inline__nav a.is-active {
  color: var(--accent);
}
</style>
