<template>
  <footer class="site-footer">
    <div class="container site-footer__inner">
      <p class="site-footer__meta">
        <span>© {{ years }} {{ site.author }}</span>
        <a :href="rssUrl">RSS</a>
        <a :href="site.repository" target="_blank" rel="noopener noreferrer">源码</a>
      </p>
      <SocialLinks variant="icons" />
      <button type="button" class="site-footer__top" @click="toTop">
        回到顶部
        <AppIcon name="arrow-up" :size="13" />
      </button>
    </div>
  </footer>
</template>

<script setup>
import AppIcon from './AppIcon.vue'
import SocialLinks from './SocialLinks.vue'
import { rssUrl, site } from '../config/site.js'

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
  margin-top: auto;
  padding: 28px 0 calc(84px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--border-subtle);
}

.site-footer__inner {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  align-items: center;
}

.site-footer__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  align-items: center;
  margin: 0 auto 0 0;
  font-size: 0.8rem;
  color: var(--text-muted);
}

.site-footer__meta a {
  color: var(--text-secondary);
}

.site-footer__meta a:hover,
.site-footer__top:hover {
  color: var(--accent);
}

.site-footer__top {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.site-footer__top svg {
  transition: transform 0.3s var(--ease-out-expo);
}

.site-footer__top:hover svg {
  transform: translateY(-3px);
}

@media (width <= 480px) {
  .site-footer__meta {
    flex-basis: 100%;
  }
}
</style>
