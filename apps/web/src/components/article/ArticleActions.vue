<template>
  <div class="article-actions">
    <template v-if="serverFeaturesEnabled">
      <a v-if="!currentUser && !sessionLoading" class="action" :href="loginHref" title="使用 GitHub 登录后即可点赞">
        <AppIcon name="heart" :size="16" />
        <span>登录后点赞</span>
        <span v-if="stats" class="action__count">{{ stats.likes }}</span>
      </a>
      <button
        v-else
        type="button"
        class="action"
        :class="{ 'is-active': stats?.liked, 'is-popping': popping }"
        :aria-pressed="Boolean(stats?.liked)"
        :disabled="!stats || pending"
        @click="toggleLike"
      >
        <span class="action__heart" aria-hidden="true">
          <AppIcon :name="stats?.liked ? 'heart-filled' : 'heart'" :size="16" />
        </span>
        <span>{{ stats?.liked ? '已点赞' : '点赞' }}</span>
        <span v-if="stats" class="action__count">{{ stats.likes }}</span>
      </button>

      <span v-if="stats" class="action action--static">
        <AppIcon name="eye" :size="16" />
        <span>{{ stats.views }} 次阅读</span>
      </span>
    </template>

    <button type="button" class="action" @click="share">
      <AppIcon :name="shared ? 'check' : 'share'" :size="16" />
      <span>{{ shareLabel }}</span>
    </button>

    <p v-if="error" class="article-actions__error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '../AppIcon.vue'
import { serverFeaturesEnabled } from '../../config/server.js'
import { currentUser, sessionLoading } from '../../composables/useSession.js'
import { apiRequest, errorMessage, loginUrl } from '../../utils/api.js'
import { copyText } from '../../utils/clipboard.js'

const props = defineProps({
  slug: { type: String, required: true },
  title: { type: String, required: true },
  summary: { type: String, default: '' }
})

const route = useRoute()
const stats = ref(null)
const pending = ref(false)
const error = ref('')
const shareLabel = ref('分享')
const shared = ref(false)
// 点亮时播放一次心跳动画
const popping = ref(false)
let shareTimer = 0
let popTimer = 0

const loginHref = computed(() => loginUrl(route.fullPath))
const articlePath = slug => `/articles/${encodeURIComponent(slug)}`

async function loadStats(slug, { countView = true } = {}) {
  error.value = ''
  if (!serverFeaturesEnabled) return
  if (countView) stats.value = null
  try {
    // 先记一次阅读（同一浏览器每天只计一次），再读取统计
    if (countView) await apiRequest(`${articlePath(slug)}/views`, { method: 'POST' }).catch(() => null)
    const result = await apiRequest(`${articlePath(slug)}/stats`)
    if (slug === props.slug) stats.value = result
  } catch {
    // 互动服务不可用时只隐藏统计，不影响阅读
  }
}

async function toggleLike() {
  if (!stats.value || pending.value) return
  const liked = !stats.value.liked
  pending.value = true
  error.value = ''
  // 先更新界面，失败时再回滚
  stats.value = { ...stats.value, liked, likes: stats.value.likes + (liked ? 1 : -1) }
  popping.value = liked
  clearTimeout(popTimer)
  if (liked) popTimer = setTimeout(() => (popping.value = false), 700)
  try {
    await apiRequest(`${articlePath(props.slug)}/like`, { method: liked ? 'PUT' : 'DELETE' })
  } catch (reason) {
    stats.value = { ...stats.value, liked: !liked, likes: stats.value.likes + (liked ? -1 : 1) }
    error.value = errorMessage(reason, '点赞失败，请稍后重试')
  } finally {
    pending.value = false
  }
}

async function share() {
  const url = location.href.split('#')[0]
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: props.title, text: props.summary, url })
      return
    } catch (reason) {
      if (reason?.name === 'AbortError') return
    }
  }
  const copied = await copyText(url)
  shared.value = copied
  shareLabel.value = copied ? '链接已复制' : '复制失败'
  clearTimeout(shareTimer)
  shareTimer = setTimeout(() => {
    shared.value = false
    shareLabel.value = '分享'
  }, 2000)
}

watch(() => props.slug, slug => loadStats(slug), { immediate: true })
// 登录状态变化后重新读取「是否已点赞」
watch(currentUser, () => loadStats(props.slug, { countView: false }))
onUnmounted(() => {
  clearTimeout(shareTimer)
  clearTimeout(popTimer)
})
</script>

<style scoped>
.article-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.action {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  min-height: 38px;
  padding: 7px 15px;
  font-size: 0.84rem;
  color: var(--text-secondary);
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-pill);
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast),
    background-color var(--transition-fast);
}

a.action:hover,
button.action:hover:not(:disabled) {
  color: var(--accent);
  border-color: var(--accent-border);
}

.action.is-active {
  color: var(--danger);
  background: var(--danger-muted);
  border-color: transparent;
}

button.action.is-active:hover:not(:disabled) {
  color: var(--danger);
  border-color: var(--danger);
}

.action__heart {
  position: relative;
  display: grid;
  place-items: center;
}

/* 点亮：心形弹跳，外圈扩散一道光环 */
.is-popping .action__heart svg {
  animation: heart-pop 0.6s var(--ease-spring);
}

.is-popping .action__heart::after {
  position: absolute;
  inset: -6px;
  content: '';
  border: 2px solid currentcolor;
  border-radius: 50%;
  animation: heart-ring 0.6s ease-out forwards;
}

@keyframes heart-pop {
  0% {
    transform: scale(1);
  }

  35% {
    transform: scale(1.4);
  }

  65% {
    transform: scale(0.9);
  }

  100% {
    transform: scale(1);
  }
}

@keyframes heart-ring {
  from {
    opacity: 0.7;
    transform: scale(0.3);
  }

  to {
    opacity: 0;
    transform: scale(1.5);
  }
}

.action--static {
  background: transparent;
  border-color: transparent;
}

.action__count {
  font: 0.76rem var(--font-mono);
  color: var(--text-muted);
}

.action.is-active .action__count {
  color: inherit;
}

.article-actions__error {
  flex-basis: 100%;
  margin: 0;
  font-size: 0.8rem;
  color: var(--danger);
}
</style>
