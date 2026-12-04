<template>
  <div class="page">
    <div class="container about">
      <PageHeader eyebrow="ABOUT" title="关于" description="关于我，也关于这个博客。" />

      <section v-reveal class="about-intro" aria-labelledby="about-me">
        <span class="about-intro__avatar">
          <img :src="avatar" alt="Jwz 的头像" width="112" height="112" />
        </span>
        <div class="about-intro__text">
          <h2 id="about-me" class="about-heading">你好，我是 Jwz</h2>
          <p>
            一名在校大学生，对编程和各种新技术充满好奇，平时喜欢折腾点小东西。学到新知识时，我会把过程整理成笔记；遇到想不明白的事，也会写成随笔，慢慢把思路理清楚。
          </p>
          <p>我相信持续学习和记录是成长最可靠的方式，希望这个博客能见证自己一点一点的进步。</p>
        </div>
      </section>

      <section v-reveal class="about-section" aria-labelledby="about-blog">
        <h2 id="about-blog" class="about-heading">在这里你会读到</h2>
        <div class="about-cards">
          <RouterLink
            v-for="category in categories"
            :key="category.type"
            v-spotlight
            :to="{ path: '/articles', query: { type: category.type } }"
            class="about-card"
          >
            <span class="about-card__count">{{ category.count }}</span>
            <span class="about-card__name">{{ category.name }}</span>
            <span class="about-card__desc">{{ category.desc }}</span>
          </RouterLink>
        </div>
      </section>

      <section v-reveal class="about-section" aria-labelledby="about-stack">
        <h2 id="about-stack" class="about-heading">常用的技术</h2>
        <ul class="stack-list">
          <li v-for="tech in techStack" :key="tech.name">
            <span class="stack-list__mark" aria-hidden="true">{{ tech.name.slice(0, 1) }}</span>
            <span class="stack-list__name">{{ tech.name }}</span>
            <span class="stack-list__desc">{{ tech.desc }}</span>
          </li>
        </ul>
      </section>

      <section class="about-section" aria-labelledby="about-timeline">
        <h2 id="about-timeline" v-reveal class="about-heading">博客历程</h2>
        <ol class="timeline">
          <li v-for="item in timeline" :key="item.date" v-reveal>
            <time class="timeline__date">{{ item.date }}</time>
            <h3 class="timeline__title">{{ item.title }}</h3>
            <p class="timeline__desc">{{ item.desc }}</p>
          </li>
        </ol>
      </section>

      <section v-reveal class="about-section" aria-labelledby="about-contact">
        <h2 id="about-contact" class="about-heading">找到我</h2>
        <p class="about-section__lead">欢迎在这些地方关注我，也可以通过 RSS 订阅博客的更新。</p>
        <SocialLinks variant="buttons" with-rss />
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import PageHeader from '../components/PageHeader.vue'
import SocialLinks from '../components/SocialLinks.vue'
import { publishedArticles } from '../composables/useManagedArticles.js'
import { site } from '../config/site.js'
import { assetUrl } from '../utils/assets.js'

const avatar = assetUrl(site.avatar)

const descriptions = {
  知识: { name: '技术笔记', desc: '学习过程中整理的知识点、踩过的坑和实践记录。' },
  随笔: { name: '生活随笔', desc: '关于学习、选择与日常的思考，以及偶尔的碎碎念。' }
}

const categories = computed(() => {
  const counts = new Map()
  for (const article of publishedArticles.value) counts.set(article.type, (counts.get(article.type) || 0) + 1)
  return [...counts].map(([type, count]) => ({
    type,
    count,
    name: descriptions[type]?.name || type,
    desc: descriptions[type]?.desc || ''
  }))
})

const techStack = [
  { name: 'Vue.js', desc: '前端框架，这个博客就是用它写的' },
  { name: 'Web', desc: 'HTML、CSS 与 JavaScript 基础' },
  { name: 'Git', desc: '版本控制，记录每一次修改' }
]

const timeline = [
  { date: '2025.02', title: '念头萌芽', desc: '学习前端技术时，决定搭建一个个人博客，用来记录学习过程和生活感悟。' },
  { date: '2025.07', title: '博客诞生', desc: '博客正式上线，开始在这里写笔记和随笔。' },
  { date: '2026.04', title: '博客重构', desc: '换上极简的现代设计，并重构了整个博客。' }
]
</script>

<style scoped>
.about {
  max-width: 860px;
}

.about-heading {
  margin-bottom: 16px;
  font-size: 1.35rem;
}

.about-intro {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 32px;
  align-items: start;
  padding: 32px;
  background: var(--surface-glass-soft);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
}

/* 头像外圈一道缓慢转动的金色渐变环 */
.about-intro__avatar {
  position: relative;
  display: block;
  width: 112px;
  height: 112px;
  padding: 3px;
  border-radius: 50%;
}

.about-intro__avatar::before {
  position: absolute;
  inset: 0;
  content: '';
  background: conic-gradient(from 0deg, var(--accent), transparent 30%, var(--accent-cool) 55%, transparent 80%, var(--accent));
  border-radius: 50%;
  animation: ring-spin 12s linear infinite;
}

.about-intro__avatar img {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: var(--bg-surface);
  border: 3px solid var(--bg-surface);
  border-radius: 50%;
}

@keyframes ring-spin {
  to {
    transform: rotate(360deg);
  }
}

.about-intro__text p {
  font-size: 0.95rem;
  line-height: 1.95;
}

.about-intro__text p:last-child {
  margin-bottom: 0;
}

.about-section {
  margin-top: 56px;
}

.about-section__lead {
  font-size: 0.92rem;
}

/* 内容分类 */
.about-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}

.about-card {
  position: relative;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 14px;
  align-items: baseline;
  padding: 20px 22px;
  color: inherit;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-lift),
    transform var(--transition-lift);
}

.about-card:hover {
  color: inherit;
  border-color: var(--accent-border);
  box-shadow: var(--shadow-sm);
  transform: translateY(-3px);
}

.about-card__count {
  grid-row: span 2;
  font: 600 2rem/1 var(--font-serif);
  color: var(--accent);
}

.about-card__name {
  font-weight: 600;
  color: var(--text-primary);
}

.about-card__desc {
  font-size: 0.82rem;
  line-height: 1.7;
  color: var(--text-muted);
}

/* 技术 */
.stack-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.stack-list li {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr);
  gap: 2px 14px;
  align-items: center;
  padding: 16px 18px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  transition:
    border-color var(--transition-fast),
    transform var(--transition-lift);
}

.stack-list li:hover {
  border-color: var(--border-primary);
  transform: translateY(-2px);
}

.stack-list__mark {
  display: grid;
  grid-row: span 2;
  place-items: center;
  width: 40px;
  height: 40px;
  font: 600 1rem var(--font-mono);
  color: var(--accent);
  background: var(--accent-muted);
  border-radius: var(--radius-sm);
}

.stack-list__name {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-primary);
}

.stack-list__desc {
  font-size: 0.8rem;
  color: var(--text-muted);
}

/* 时间线 */
.timeline {
  position: relative;
  display: grid;
  gap: 28px;
  padding-left: 28px;
}

.timeline::before {
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: 5px;
  width: 1px;
  content: '';
  background: linear-gradient(to bottom, var(--accent), var(--border-primary) 40%);
}

.timeline li {
  position: relative;
}

.timeline li::before {
  position: absolute;
  top: 6px;
  left: -28px;
  width: 11px;
  height: 11px;
  content: '';
  background: var(--bg-primary);
  border: 2px solid var(--accent);
  border-radius: 50%;
}

/* 最近的一站：实心圆点，外圈缓慢闪烁 */
.timeline li:last-child::before {
  color: var(--accent);
  background: var(--accent);
  animation: timeline-pulse 2.4s ease-in-out infinite;
}

@keyframes timeline-pulse {
  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, currentcolor 18%, transparent);
  }
}

.timeline__date {
  font: 0.74rem var(--font-mono);
  color: var(--accent);
  letter-spacing: 0.06em;
}

.timeline__title {
  margin: 4px 0 6px;
  font-size: 1.05rem;
}

.timeline__desc {
  margin: 0;
  font-size: 0.88rem;
}

@media (width <= 640px) {
  .about-intro {
    grid-template-columns: 1fr;
    gap: 20px;
    padding: 24px;
  }

  .about-intro__avatar {
    width: 84px;
    height: 84px;
  }

  .about-section {
    margin-top: 44px;
  }
}
</style>
