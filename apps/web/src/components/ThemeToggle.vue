<template>
  <button
    class="theme-toggle"
    type="button"
    :aria-label="`当前主题：${current.label}，点击切换为${next.label}`"
    :title="`主题：${current.label}`"
    @click="switchTheme"
  >
    <Transition name="spin" mode="out-in">
      <AppIcon :key="current.value" :name="current.icon" :size="17" />
    </Transition>
  </button>
</template>

<script setup>
import { computed, nextTick } from 'vue'
import AppIcon from './AppIcon.vue'
import { theme } from '../composables/useTheme.js'

const options = [
  { value: 'system', label: '跟随系统', icon: 'monitor' },
  { value: 'light', label: '浅色', icon: 'sun' },
  { value: 'dark', label: '深色', icon: 'moon' }
]

const index = computed(() => Math.max(0, options.findIndex(option => option.value === theme.value)))
const current = computed(() => options[index.value])
const next = computed(() => options[(index.value + 1) % options.length])

/** 新主题从按钮所在位置以圆形展开；浏览器不支持或用户希望减少动效时直接切换。 */
async function switchTheme(event) {
  const value = next.value.value
  const root = document.documentElement
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    theme.value = value
    return
  }

  const rect = event.currentTarget.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))

  root.classList.add('is-theme-switching')
  const transition = document.startViewTransition(async () => {
    theme.value = value
    await nextTick()
  })
  try {
    await transition.ready
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' }
    )
    await transition.finished
  } catch {
    // 动画被打断（例如连续点击）时，新主题已经生效，忽略即可
  } finally {
    root.classList.remove('is-theme-switching')
  }
}
</script>

<style scoped>
.theme-toggle {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 36px;
  height: 36px;
  color: var(--text-secondary);
  border: 1px solid var(--border-subtle);
  border-radius: 50%;
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast),
    background-color var(--transition-fast);
}

.theme-toggle:hover {
  color: var(--accent);
  background: var(--bg-elevated);
  border-color: var(--accent-border);
}

.spin-enter-active,
.spin-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.spin-enter-from {
  opacity: 0;
  transform: rotate(-60deg) scale(0.7);
}

.spin-leave-to {
  opacity: 0;
  transform: rotate(60deg) scale(0.7);
}
</style>
