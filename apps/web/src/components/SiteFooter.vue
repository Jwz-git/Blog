<template>
  <footer class="site-footer">
    <div class="site-footer__inner">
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

    <div class="site-footer__meta">
      <span>© {{ years }} {{ site.author }}</span>
      <span aria-hidden="true">·</span>
      <span>
        用 Vue 与 Markdown 搭建，
        <a :href="site.repository" target="_blank" rel="noopener noreferrer">源码在 GitHub</a>
      </span>
    </div>
  </footer>
</template>

<script setup>
import SocialLinks from './SocialLinks.vue'
import { rssUrl, site } from '../config/site.js'

const links = [
  { path: '/articles', label: '文章' },
  { path: '/friendlink', label: '友链' },
  { path: '/about', label: '关于' }
]

const currentYear = new Date().getFullYear()
const years = currentYear > site.since ? `${site.since}–${currentYear}` : String(site.since)
</script>

<style scoped>
.site-footer {
  margin-top: auto;
  padding: 56px 24px 32px;
  border-top: 1px solid var(--border-subtle);
}

.site-footer__inner {
  display: flex;
  flex-wrap: wrap;
  gap: 24px 48px;
  align-items: center;
  justify-content: space-between;
  max-width: var(--max-width);
  margin: 0 auto;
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
  max-width: var(--max-width);
  margin: 32px auto 0;
  padding-top: 20px;
  font-size: 0.76rem;
  color: var(--text-muted);
  border-top: 1px dashed var(--border-subtle);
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
    /* 给右下角的音乐播放器留出位置 */
    padding: 44px 20px calc(96px + env(safe-area-inset-bottom));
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
  .site-footer {
    padding-inline: 16px;
  }
}
</style>
