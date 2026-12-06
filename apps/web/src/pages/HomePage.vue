<template>
  <div class="home">
    <div class="container">
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero__copy">
          <h1 id="hero-title" class="hero__title">
            <span class="hero__line"><span>在代码与生活的</span></span>
            <span class="hero__line"><em class="text-gradient">缝隙里写字。</em></span>
          </h1>
          <p class="hero__subtitle">你好，我是 Jwz。这里收集学习途中留下的技术笔记，也保存那些不太好归类的想法。</p>
          <div class="hero__actions">
            <RouterLink to="/articles" class="hero__primary">
              翻阅文章
              <AppIcon name="arrow-up-right" :size="16" />
            </RouterLink>
            <RouterLink to="/about" class="hero__secondary">
              关于我
              <AppIcon name="arrow-right" :size="14" />
            </RouterLink>
          </div>
        </div>

        <div class="hero__object" aria-hidden="true">
          <div class="hero__orbit"></div>
          <div class="hero__avatar"><img :src="avatar" alt="" width="158" height="158" /></div>
        </div>
      </section>

      <section class="recent" aria-labelledby="recent-title">
        <header class="recent__header">
          <h2 id="recent-title" class="recent__title">最近文章</h2>
          <RouterLink to="/articles" class="recent__more">
            全部 {{ articles.length }} 篇
            <AppIcon name="arrow-right" :size="14" />
          </RouterLink>
        </header>
        <ul class="recent__list">
          <li v-for="article in recent" :key="article.slug">
            <ArticleListItem :article="article" :heading-level="3" />
          </li>
        </ul>
        <p v-if="!recent.length" class="recent__empty">还没有发表文章。</p>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import ArticleListItem from '../components/article/ArticleListItem.vue'
import { publishedArticles as articles } from '../composables/useManagedArticles.js'
import { site } from '../config/site.js'
import { assetUrl } from '../utils/assets.js'

const avatar = assetUrl(site.avatar)
const recent = computed(() => articles.value.slice(0, 5))
</script>

<style scoped>
.home {
  padding: clamp(36px, 7vw, 80px) 0 clamp(64px, 9vw, 104px);
}

/* ---------- 开头：标题、简介与头像 ---------- */
.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 48px;
  align-items: center;
  padding-bottom: clamp(44px, 7vw, 72px);
  border-bottom: 1px solid var(--border-subtle);
}

.hero__title {
  margin-bottom: 22px;
  font-size: clamp(2.5rem, 5.6vw, 4.2rem);
  font-weight: 900;
  line-height: 1.18;
  letter-spacing: -0.05em;
}

/* 每一行单独裁切，文字从行底升起 */
.hero__line {
  display: block;
  padding-bottom: 0.08em;
  margin-bottom: -0.08em;
  overflow: hidden;
}

.hero__line > * {
  display: inline-block;
  animation: line-up 1.1s var(--ease-out-expo) 0.12s both;
}

.hero__line + .hero__line > * {
  animation-delay: 0.22s;
}

.hero__title em {
  font-style: normal;
  font-weight: 400;
}

.hero__subtitle {
  max-width: 500px;
  margin-bottom: 30px;
  font-size: 1rem;
  line-height: 1.9;
  animation: rise 1s var(--ease-out-expo) 0.42s both;
}

.hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 26px;
  align-items: center;
  animation: rise 1s var(--ease-out-expo) 0.52s both;
}

.hero__primary {
  display: inline-flex;
  gap: 24px;
  align-items: center;
  padding: 12px 18px 12px 22px;
  font-size: 0.88rem;
  color: var(--bg-primary);
  background: var(--text-primary);
  border-radius: var(--radius-pill);
  transition:
    color 0.28s ease,
    background-color 0.28s ease;
}

.hero__primary:hover {
  color: var(--accent-contrast);
  background: var(--accent-hover);
}

.hero__primary svg,
.hero__secondary svg {
  transition: transform 0.28s var(--ease-out);
}

.hero__primary:hover svg {
  transform: translate(2px, -2px);
}

.hero__secondary {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 0.88rem;
  color: var(--text-secondary);
}

.hero__secondary:hover {
  color: var(--accent);
}

.hero__secondary:hover svg {
  transform: translateX(3px);
}

/* 头像与一圈细轨道 */
.hero__object {
  position: relative;
  isolation: isolate;
  width: 220px;
  height: 220px;
  animation: orbit-in 1.4s var(--ease-out-expo) 0.18s both;
}

.hero__object::before {
  position: absolute;
  inset: -20%;
  z-index: -1;
  content: '';
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--accent) 14%, transparent) 0%,
    color-mix(in srgb, var(--accent-cool) 6%, transparent) 40%,
    transparent 68%
  );
  border-radius: 50%;
}

.hero__orbit {
  position: absolute;
  inset: 0;
  border: 1px solid var(--border-primary);
  border-radius: 50%;
}

.hero__orbit::before {
  position: absolute;
  top: 22px;
  right: 34px;
  width: 7px;
  height: 7px;
  content: '';
  background: var(--accent);
  border-radius: 50%;
  box-shadow: 0 0 18px var(--accent);
}

.hero__avatar {
  position: absolute;
  inset: 30px;
  overflow: hidden;
  background: radial-gradient(circle at 35% 30%, var(--hero-orb-start), var(--hero-orb-end) 65%);
  border: 1px solid var(--border-primary);
  border-radius: 50%;
  box-shadow: var(--shadow-md);
}

.hero__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* ---------- 最近文章 ---------- */
.recent {
  padding-top: clamp(36px, 6vw, 56px);
}

.recent__header {
  display: flex;
  gap: 16px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 4px;
}

.recent__title {
  font-size: 1.45rem;
}

.recent__more {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 6px;
  align-items: center;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.recent__more svg {
  transition: transform 0.28s var(--ease-out);
}

.recent__more:hover {
  color: var(--accent);
}

.recent__more:hover svg {
  transform: translateX(3px);
}

.recent__list li:last-child > .article-card {
  border-bottom: none;
}

.recent__empty {
  padding: 32px 0;
  color: var(--text-muted);
}

@keyframes line-up {
  from {
    opacity: 0;
    transform: translateY(105%);
  }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}

@keyframes orbit-in {
  from {
    opacity: 0;
    transform: scale(0.94);
  }
}

/* ---------- 窄屏：头像缩小放到标题上方 ---------- */
@media (width <= 720px) {
  .hero {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .hero__object {
    order: -1;
    width: 76px;
    height: 76px;
  }

  .hero__object::before,
  .hero__orbit::before {
    display: none;
  }

  .hero__avatar {
    inset: 7px;
  }

  .hero__title {
    font-size: clamp(2.4rem, 11.5vw, 3.4rem);
  }
}
</style>
