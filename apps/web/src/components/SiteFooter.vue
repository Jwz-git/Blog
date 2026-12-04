<template>
  <footer class="site-footer">
    <div class="container site-footer__inner">
      <div class="site-footer__brand">
        <RouterLink to="/" class="site-footer__sign" aria-label="返回首页">JWZ<span>°</span></RouterLink>
        <p>{{ site.description }}</p>
      </div>

      <nav class="site-footer__nav" aria-label="页脚导航">
        <RouterLink v-for="link in links" :key="link.path" :to="link.path">{{ link.label }}</RouterLink>
        <a :href="rssUrl">RSS</a>
      </nav>

      <SocialLinks variant="icons" />
    </div>

    <div class="container">
      <div class="site-footer__meta">
        <span>© {{ years }} {{ site.author }}</span>
        <span aria-hidden="true">·</span>
        <span>
          用 Vue 与 Markdown 搭建，
          <a :href="site.repository" target="_blank" rel="noopener noreferrer">源码在 GitHub</a>
        </span>
        <button type="button" class="site-footer__top" @click="toTop">
          回到顶部
          <AppIcon name="arrow-up" :size="13" />
        </button>
      </div>
    </div>
  </footer>
</template>

<script setup>
import AppIcon from './AppIcon.vue'
import SocialLinks from './SocialLinks.vue'
import { rssUrl, site } from '../config/site.js'

const links = [
  { path: '/articles', label: '文章' },
  { path: '/friendlink', label: '友链' },
  { path: '/about', label: '关于' }
]

const currentYear = new Date().getFullYear()
const years = currentYear > site.since ? `${site.since}–${currentYear}` : String(site.since)

const toTop = () =>
  window.scrollTo({
    top: 0,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  })
</script>

<style scoped>
/* 底部多留一些空白，滚动到底时右下角的音乐播放器不会压住页脚内容 */
.site-footer {
  position: relative;
  margin-top: auto;
  padding: 56px 0 calc(92px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--border-subtle);
}

/* 顶部边线中间的一小段金色 */
.site-footer::before {
  position: absolute;
  top: -1px;
  left: 50%;
  width: min(240px, 40%);
  height: 1px;
  content: '';
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  transform: translateX(-50%);
}

.site-footer__inner {
  display: flex;
  flex-wrap: wrap;
  gap: 24px 48px;
  align-items: center;
  justify-content: space-between;
}

.site-footer__brand {
  display: flex;
  gap: 18px;
  align-items: center;
  min-width: 0;
}

.site-footer__brand p {
  max-width: 340px;
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.6;
  color: var(--text-muted);
}

.site-footer__sign {
  flex: 0 0 auto;
  font: 700 1.3rem/1 var(--font-serif);
  color: var(--text-primary);
  letter-spacing: 0.22em;
}

.site-footer__sign span {
  color: var(--accent);
}

.site-footer__nav {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  margin-left: auto;
}

.site-footer__nav a {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.site-footer__nav a:hover {
  color: var(--accent);
}

.site-footer__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  align-items: center;
  margin-top: 32px;
  padding-top: 20px;
  font-size: 0.76rem;
  color: var(--text-muted);
  border-top: 1px dashed var(--border-subtle);
}

.site-footer__top {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin-left: auto;
  font-size: 0.76rem;
  color: var(--text-secondary);
}

.site-footer__top svg {
  transition: transform 0.3s var(--ease-out-expo);
}

.site-footer__top:hover {
  color: var(--accent);
}

.site-footer__top:hover svg {
  transform: translateY(-3px);
}

.site-footer__meta a {
  color: var(--text-secondary);
  text-decoration: underline;
  text-decoration-color: var(--border-primary);
  text-underline-offset: 3px;
}

.site-footer__meta a:hover {
  color: var(--accent);
  text-decoration-color: currentcolor;
}

@media (width <= 768px) {
  .site-footer {
    padding-top: 44px;
  }

  .site-footer__inner {
    flex-direction: column;
    align-items: flex-start;
  }

  .site-footer__brand {
    flex-direction: column;
    gap: 12px;
    align-items: flex-start;
  }

  .site-footer__nav {
    margin-left: 0;
  }
}

@media (width <= 480px) {
  .site-footer__top {
    margin-left: 0;
  }
}
</style>
