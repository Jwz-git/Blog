<template>
  <div v-if="serverFeaturesEnabled" ref="root" class="user-menu">
    <a v-if="!currentUser && !sessionLoading" class="login-link" :href="loginHref" aria-label="GitHub 登录">
      <AppIcon name="github" :size="15" />
      <span>登录</span>
    </a>

    <template v-else-if="currentUser">
      <button
        ref="trigger"
        class="user-trigger"
        type="button"
        aria-haspopup="true"
        :aria-expanded="open"
        :aria-label="`账号菜单：${currentUser.login}`"
        @click="open = !open"
      >
        <img v-if="currentUser.avatarUrl" :src="currentUser.avatarUrl" alt="" width="24" height="24" />
        <span v-else class="user-trigger__initial" aria-hidden="true">{{ initial }}</span>
        <span class="user-trigger__name">{{ currentUser.login }}</span>
        <AppIcon class="user-trigger__chevron" name="chevron-down" :size="14" />
      </button>

      <Transition name="pop">
        <div v-if="open" class="user-popover">
          <p class="user-popover__who">
            <span>{{ currentUser.login }}</span>
            <small>{{ isAdmin ? '管理员' : '已通过 GitHub 登录' }}</small>
          </p>
          <RouterLink v-if="isAdmin" to="/write" @click="open = false">写作台</RouterLink>
          <RouterLink v-if="isAdmin" to="/admin" @click="open = false">管理后台</RouterLink>
          <button type="button" :disabled="loggingOut" @click="handleLogout">
            {{ loggingOut ? '正在退出…' : '退出登录' }}
          </button>
        </div>
      </Transition>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from './AppIcon.vue'
import { serverFeaturesEnabled } from '../config/server.js'
import { currentUser, loadSession, logout, sessionLoading } from '../composables/useSession.js'
import { loginUrl } from '../utils/api.js'

const route = useRoute()
const root = ref(null)
const trigger = ref(null)
const open = ref(false)
const loggingOut = ref(false)

const isAdmin = computed(() => currentUser.value?.role === 'admin')
const initial = computed(() => currentUser.value?.login?.slice(0, 1).toUpperCase() || '?')
// 登录完成后回到当前页面
const loginHref = computed(() => loginUrl(route.fullPath))

async function handleLogout() {
  loggingOut.value = true
  try {
    await logout()
  } finally {
    loggingOut.value = false
    open.value = false
  }
}

const onPointerDown = event => {
  if (open.value && !root.value?.contains(event.target)) open.value = false
}
const onKeydown = event => {
  if (event.key !== 'Escape' || !open.value) return
  open.value = false
  trigger.value?.focus()
}

watch(() => route.fullPath, () => (open.value = false))

onMounted(() => {
  loadSession()
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.user-menu {
  position: relative;
}

.login-link,
.user-trigger {
  display: flex;
  gap: 7px;
  align-items: center;
  min-height: 36px;
  padding: 6px 12px;
  font-size: 0.8rem;
  color: var(--text-secondary);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-pill);
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast),
    background-color var(--transition-fast);
}

.login-link:hover,
.user-trigger:hover,
.user-trigger[aria-expanded='true'] {
  color: var(--text-primary);
  background: var(--bg-elevated);
  border-color: var(--border-primary);
}

.user-trigger {
  padding: 4px 10px 4px 4px;
}

.user-trigger img,
.user-trigger__initial {
  width: 26px;
  height: 26px;
  border-radius: 50%;
}

.user-trigger__initial {
  display: grid;
  place-items: center;
  font: 600 0.75rem var(--font-mono);
  color: var(--accent);
  background: var(--accent-muted);
}

.user-trigger__name {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-trigger__chevron {
  color: var(--text-muted);
  transition: transform var(--transition-fast);
}

.user-trigger[aria-expanded='true'] .user-trigger__chevron {
  transform: rotate(180deg);
}

.user-popover {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 20;
  display: grid;
  min-width: 180px;
  padding: 6px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  transform-origin: top right;
}

.user-popover__who {
  display: grid;
  gap: 2px;
  margin: 0 0 6px;
  padding: 8px 10px 10px;
  font-size: 0.85rem;
  color: var(--text-primary);
  border-bottom: 1px solid var(--border-subtle);
}

.user-popover__who small {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.user-popover a,
.user-popover button {
  padding: 8px 10px;
  font-size: 0.85rem;
  color: var(--text-secondary);
  text-align: left;
  border-radius: var(--radius-sm);
}

.user-popover a:hover,
.user-popover button:hover:not(:disabled) {
  color: var(--text-primary);
  background: var(--bg-surface-hover);
}

.pop-enter-active,
.pop-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.97);
}

@media (width <= 768px) {
  .user-trigger__name,
  .user-trigger__chevron {
    display: none;
  }

  .user-trigger {
    padding: 4px;
  }
}
</style>
