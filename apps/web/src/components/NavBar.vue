<template>
  <header class="navbar" :class="{ 'is-scrolled': isScrolled, 'is-open': menuOpen, 'is-hidden': hidden }" @focusin="hidden = false">
    <div class="navbar__inner">
      <RouterLink to="/" class="brand" aria-label="Jwz's Blog 首页">
        <span class="brand__mark"><img :src="brandIcon" alt="" width="23" height="23" /></span>
        <span class="brand__text">JWZ</span>
      </RouterLink>

      <nav id="site-navigation" ref="drawer" class="navbar__links" aria-label="主导航">
        <span
          class="nav-indicator"
          :class="{ 'is-visible': indicator.visible, 'is-ready': indicatorReady }"
          :style="{
            '--x': `${indicator.x}px`,
            '--y': `${indicator.y}px`,
            '--w': `${indicator.width}px`,
            '--h': `${indicator.height}px`
          }"
          aria-hidden="true"
        ></span>
        <RouterLink
          v-for="(link, index) in navLinks"
          :key="link.path"
          :to="link.path"
          class="nav-link"
          :class="{ 'is-active': isActive(link.path) }"
          :style="{ '--i': index }"
        >
          {{ link.label }}
        </RouterLink>
        <SocialLinks class="navbar__social" variant="icons" with-rss />
      </nav>

      <div class="navbar__actions">
        <ThemeToggle />
        <UserMenu />
        <button
          ref="toggle"
          class="menu-toggle"
          type="button"
          :aria-label="menuOpen ? '关闭导航菜单' : '打开导航菜单'"
          :aria-expanded="menuOpen"
          aria-controls="site-navigation"
          @click="menuOpen = !menuOpen"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
      </div>
    </div>

    <Transition name="fade">
      <div v-if="menuOpen" class="navbar__backdrop" aria-hidden="true" @click="menuOpen = false"></div>
    </Transition>
  </header>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ThemeToggle from './ThemeToggle.vue'
import UserMenu from './UserMenu.vue'
import SocialLinks from './SocialLinks.vue'
import { assetUrl } from '../utils/assets.js'
import { serverFeaturesEnabled } from '../config/server.js'
import { currentUser } from '../composables/useSession.js'

const brandIcon = assetUrl('/image/icon.png')
const route = useRoute()
const menuOpen = ref(false)
const isScrolled = ref(false)
const drawer = ref(null)
const toggle = ref(null)
const indicator = ref({ x: 0, y: 0, width: 0, height: 0, visible: false })
const indicatorReady = ref(false)

const canWrite = computed(() => serverFeaturesEnabled && (import.meta.env.DEV || currentUser.value?.role === 'admin'))
const navLinks = computed(() => [
  { path: '/', label: '首页' },
  { path: '/articles', label: '文章' },
  ...(canWrite.value ? [{ path: '/write', label: '写作' }] : []),
  { path: '/friendlink', label: '友链' },
  { path: '/about', label: '关于' }
])

// 文章详情页也归属「文章」栏目
const isActive = path => (path === '/' ? route.path === '/' : route.path === path || route.path.startsWith(`${path}/`))

/*
 * 阅读文章时向下滚动自动收起导航栏，向上滚动再出现，给正文留出更多空间。
 * 只在文章页生效；其他页面导航栏始终可见。
 */
const hidden = ref(false)
const autoHide = computed(() => route.name === 'ArticleDetail')
let lastScrollY = 0

function onScroll() {
  const y = window.scrollY
  isScrolled.value = y > 10
  if (!autoHide.value || menuOpen.value || y < 120) {
    hidden.value = false
    lastScrollY = y
    return
  }
  // 忽略细微的抖动，累计滚动超过几像素再切换
  if (Math.abs(y - lastScrollY) < 8) return
  hidden.value = y > lastScrollY
  lastScrollY = y
}
const onResize = () => window.innerWidth > 768 && (menuOpen.value = false)
const onKeydown = event => {
  if (event.key !== 'Escape' || !menuOpen.value) return
  menuOpen.value = false
  toggle.value?.focus()
}

/* 桌面端当前栏目下方的胶囊：量出激活链接的位置，切换页面时滑过去 */
function measureIndicator() {
  const active = drawer.value?.querySelector('.nav-link.is-active')
  if (!active || window.innerWidth <= 768) {
    indicator.value = { ...indicator.value, visible: false }
    return
  }
  indicator.value = {
    x: active.offsetLeft,
    y: active.offsetTop,
    width: active.offsetWidth,
    height: active.offsetHeight,
    visible: true
  }
  // 第一次定位不做动画，之后再开启过渡，避免页面打开时胶囊从左侧滑进来
  if (!indicatorReady.value) requestAnimationFrame(() => requestAnimationFrame(() => (indicatorReady.value = true)))
}

watch([() => route.path, () => navLinks.value.length], measureIndicator, { flush: 'post' })

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false
    hidden.value = false
  }
)
watch(menuOpen, async open => {
  document.body.classList.toggle('is-locked', open)
  if (!open) return
  await nextTick()
  drawer.value?.querySelector('a')?.focus()
})

let resizeObserver = null

onMounted(() => {
  onScroll()
  measureIndicator()
  // 字体加载完成、窗口缩放或出现「写作」入口时，链接宽度都会变化
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(measureIndicator)
    resizeObserver.observe(drawer.value)
  }
  document.fonts?.ready.then(measureIndicator)
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKeydown)
  document.body.classList.remove('is-locked')
})
</script>

<style scoped>
.navbar {
  position: fixed;
  inset: 0 0 auto;
  z-index: var(--z-nav);
  height: var(--nav-height);
  background: var(--nav-bg);
  border-bottom: 1px solid transparent;
  backdrop-filter: blur(20px);
  transition:
    transform 0.32s var(--ease-out),
    border-color var(--transition-normal),
    background-color var(--transition-normal);
}

.navbar.is-scrolled {
  background: var(--nav-bg-scrolled);
  border-bottom-color: var(--border-subtle);
}

.navbar.is-hidden {
  transform: translateY(-100%);
}

.navbar__inner {
  display: flex;
  gap: 12px;
  align-items: center;
  max-width: var(--max-width);
  height: 100%;
  margin: 0 auto;
  padding: 0 24px;
}

/* Brand */
.brand {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-right: auto;
}

.brand__mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--accent-border);
  border-radius: 50%;
  transform: rotate(-8deg);
  transition:
    transform var(--transition-normal),
    background-color var(--transition-normal);
}

.brand__mark img {
  width: 23px;
  height: 23px;
  object-fit: contain;
  filter: sepia(1) saturate(0.65) brightness(1.65);
}

:root[data-theme='light'] .brand__mark img {
  filter: sepia(1) saturate(1.4) brightness(0.62);
}

.brand:hover .brand__mark {
  background: var(--accent-muted);
  transform: rotate(0deg);
}

.brand__text {
  font: 600 0.88rem/1.2 var(--font-serif);
  color: var(--text-primary);
  letter-spacing: 0.16em;
  transition: color var(--transition-fast);
}

.brand:hover .brand__text {
  color: var(--accent);
}

/* Links */
.navbar__links {
  position: relative;
  display: flex;
  gap: 6px;
  align-items: center;
}

.nav-link {
  position: relative;
  z-index: 1;
  padding: 8px 14px;
  font-size: 0.9rem;
  color: var(--text-secondary);
  letter-spacing: 0.02em;
  border-radius: var(--radius-pill);
  transition: color var(--transition-fast);
}

.nav-link:hover,
.nav-link.is-active {
  color: var(--text-primary);
}

/* 激活链接下方的胶囊，切换页面时滑动到新位置 */
.nav-indicator {
  position: absolute;
  top: var(--y);
  left: var(--x);
  width: var(--w);
  height: var(--h);
  pointer-events: none;
  background: var(--bg-elevated);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-pill);
  box-shadow: inset 0 -1px 0 var(--accent-border);
  opacity: 0;
}

.nav-indicator.is-visible {
  opacity: 1;
}

.nav-indicator.is-ready {
  transition:
    left 0.55s var(--ease-out-expo),
    width 0.55s var(--ease-out-expo),
    opacity 0.3s ease;
}

.navbar__social {
  display: none;
}

.navbar__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

/* Mobile toggle */
.menu-toggle {
  display: none;
  flex-direction: column;
  gap: 5px;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin-right: -8px;
}

.menu-toggle span {
  display: block;
  width: 20px;
  height: 1.5px;
  background: var(--text-secondary);
  border-radius: 1px;
  transition:
    transform var(--transition-normal),
    opacity var(--transition-normal);
}

.is-open .menu-toggle span:nth-child(1) {
  background: var(--text-primary);
  transform: translateY(6.5px) rotate(45deg);
}

.is-open .menu-toggle span:nth-child(2) {
  opacity: 0;
  transform: scaleX(0);
}

.is-open .menu-toggle span:nth-child(3) {
  background: var(--text-primary);
  transform: translateY(-6.5px) rotate(-45deg);
}

.navbar__backdrop {
  display: none;
}

@media (width <= 768px) {
  .navbar__inner {
    padding-inline: 20px;
  }

  .menu-toggle {
    display: flex;
  }

  .navbar__links {
    position: fixed;
    inset: 0 0 0 auto;
    z-index: 1;
    flex-direction: column;
    gap: 0;
    align-items: stretch;
    justify-content: center;
    width: min(82vw, 320px);
    height: 100dvh;
    padding: calc(40px + env(safe-area-inset-top)) 32px calc(40px + env(safe-area-inset-bottom));
    visibility: hidden;
    background: var(--bg-surface);
    border-left: 1px solid var(--border-subtle);
    transform: translateX(100%);
    transition:
      transform var(--transition-normal),
      visibility 0s linear 0.35s;
  }

  .is-open .navbar__links {
    visibility: visible;
    transform: none;
    transition: transform var(--transition-normal);
  }

  .nav-link {
    padding: 14px 0;
    font-size: 1.05rem;
    border-bottom: 1px solid var(--border-subtle);
    border-radius: 0;
  }

  .nav-link:hover,
  .nav-link.is-active {
    color: var(--accent);
    background: none;
  }

  .nav-indicator {
    display: none;
  }

  /* 抽屉打开时链接依次滑入 */
  .is-open .nav-link,
  .is-open .navbar__social {
    animation: drawer-item 0.5s var(--ease-out-expo) both;
    animation-delay: calc(var(--i, 5) * 45ms + 80ms);
  }

  .navbar__social {
    display: flex;
    margin-top: 28px;
  }

  .navbar__actions {
    position: relative;
    z-index: 2;
  }

  .navbar__backdrop {
    position: fixed;
    inset: 0;
    display: block;
    background: var(--overlay);
  }
}

@media (width <= 480px) {
  .navbar__inner {
    gap: 8px;
    padding-inline: 16px;
  }

  .menu-toggle {
    width: 44px;
    height: 44px;
  }
}

@keyframes drawer-item {
  from {
    opacity: 0;
    transform: translateX(18px);
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--transition-normal);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
