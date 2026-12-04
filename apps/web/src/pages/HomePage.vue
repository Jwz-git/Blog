<template>
  <div class="home">
    <div class="container">
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero__copy">
          <p class="eyebrow hero__eyebrow"><span aria-hidden="true"></span>PERSONAL FIELD NOTES · SINCE {{ site.since }}</p>
          <h1 id="hero-title" class="hero__title">
            <span class="hero__line"><span>在代码与生活的</span></span>
            <span class="hero__line"><em class="text-gradient">缝隙里写字。</em></span>
          </h1>
          <p class="hero__subtitle">
            你好，我是 Jwz。这里收集学习途中留下的技术笔记，也保存那些不太好归类的想法。
          </p>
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
          <div class="orbit orbit--outer"></div>
          <div class="orbit orbit--inner"></div>
          <div class="hero__avatar"><img :src="avatar" alt="" width="158" height="158" /></div>
          <span class="hero__note hero__note--top">STUDY / THINK / WRITE</span>
          <span class="hero__note hero__note--bottom">31.2304° N</span>
        </div>

        <dl class="hero__stats">
          <div>
            <dt>文章</dt>
            <dd>{{ articles.length }}</dd>
          </div>
          <div>
            <dt>话题</dt>
            <dd>{{ topics.length }}</dd>
          </div>
          <div v-if="lastUpdated" class="hero__stats-updated">
            <dt><i aria-hidden="true"></i>最近更新</dt>
            <dd>
              <time :datetime="lastUpdated">{{ formatDate(lastUpdated) }}</time>
            </dd>
          </div>
        </dl>
      </section>

      <section class="home-section" aria-labelledby="recent-title">
        <header v-reveal class="section-header">
          <div>
            <p class="eyebrow">01 / RECENT</p>
            <h2 id="recent-title" class="section-title">最近文章</h2>
          </div>
          <RouterLink to="/articles" class="section-link">
            全部 {{ articles.length }} 篇
            <AppIcon name="arrow-up-right" :size="14" />
          </RouterLink>
        </header>

        <div class="recent-grid">
          <RouterLink
            v-for="(article, index) in recent"
            :key="article.slug"
            v-reveal
            v-spotlight
            :to="`/articles/${article.slug}`"
            class="recent-card"
            :class="{ 'is-featured': index === 0 }"
          >
            <div class="recent-card__cover">
              <img
                v-if="article.cover"
                :src="assetUrl(article.cover)"
                alt=""
                loading="lazy"
                decoding="async"
                :style="{ objectPosition: article.coverPosition || 'center' }"
              />
              <span v-else class="recent-card__placeholder" aria-hidden="true">{{ article.title.slice(0, 1) }}</span>
              <span class="recent-card__index" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
              <span class="recent-card__type">{{ article.type }}</span>
            </div>
            <div class="recent-card__body">
              <p v-if="index === 0" class="recent-card__kicker"><i aria-hidden="true"></i>最新发布</p>
              <p class="recent-card__meta">
                <time :datetime="article.date">{{ formatDate(article.date) }}</time>
                <span>{{ readingInfo(article) }}</span>
              </p>
              <h3 class="recent-card__title">{{ article.title }}</h3>
              <p class="recent-card__summary">{{ article.summary }}</p>
              <p class="recent-card__tags">
                <span v-for="tag in article.tags" :key="tag"># {{ tag }}</span>
              </p>
            </div>
          </RouterLink>
        </div>
      </section>

      <section v-if="topics.length" class="home-section home-topics" aria-labelledby="topics-title">
        <header v-reveal class="section-header">
          <div>
            <p class="eyebrow">02 / TOPICS</p>
            <h2 id="topics-title" class="section-title">常写的话题</h2>
          </div>
        </header>
        <ul v-reveal class="topic-list">
          <li v-for="topic in topics" :key="topic.value">
            <RouterLink
              :to="{ path: '/articles', query: { tag: topic.value } }"
              class="chip"
              :class="{ 'is-hot': topic.count >= hotTopicCount }"
            >
              # {{ topic.value }}<span class="chip__count">{{ topic.count }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section v-reveal class="closing" aria-labelledby="closing-title">
        <div>
          <p class="eyebrow">03 / ELSEWHERE</p>
          <h2 id="closing-title" class="closing__title">偶尔输出，<br />长期生长。</h2>
        </div>
        <p class="closing__text">如果你也喜欢编程、音乐与漫无目的的思考，欢迎在其他角落找到我，或者用 RSS 订阅更新。</p>
        <SocialLinks variant="list" with-rss />
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import SocialLinks from '../components/SocialLinks.vue'
import { publishedArticles as articles } from '../composables/useManagedArticles.js'
import { site } from '../config/site.js'
import { assetUrl } from '../utils/assets.js'
import { formatDate, readingInfo } from '../utils/format.js'

const avatar = assetUrl(site.avatar)
const recent = computed(() => articles.value.slice(0, 3))

const topics = computed(() => {
  const counts = new Map()
  for (const article of articles.value) for (const tag of article.tags) counts.set(tag, (counts.get(tag) || 0) + 1)
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'zh-CN'))
})

// 出现次数最多的几个话题用强调色标出来
const hotTopicCount = computed(() => Math.max(2, topics.value[2]?.count ?? 2))

const lastUpdated = computed(() =>
  articles.value.reduce((latest, article) => {
    const date = article.updated || article.date
    return date > latest ? date : latest
  }, '')
)
</script>

<style scoped>
.home {
  padding: 40px 0 96px;
}

/* ---------- Hero ---------- */
.hero {
  position: relative;
  display: grid;
  grid-template-columns: 1.25fr 0.75fr;
  align-items: center;
  min-height: 600px;
  border-bottom: 1px solid var(--border-primary);
}

.hero__copy {
  position: relative;
  z-index: 2;
  padding-bottom: 56px;
}

.hero__eyebrow {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 34px;
}

.hero__eyebrow span {
  width: 36px;
  height: 1px;
  background: var(--accent);
  transform-origin: left center;
  animation: draw-line 1s var(--ease-out-expo) 0.05s both;
}

.hero__title {
  max-width: 650px;
  margin-bottom: 28px;
  font-size: clamp(3rem, 6.6vw, 5.4rem);
  font-weight: 900;
  line-height: 1.16;
  letter-spacing: -0.055em;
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
  max-width: 520px;
  margin-bottom: 36px;
  font-size: 1rem;
  line-height: 1.95;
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
  gap: 32px;
  align-items: center;
  padding: 13px 18px 13px 22px;
  font-size: 0.88rem;
  color: var(--bg-primary);
  background: var(--text-primary);
  border-radius: var(--radius-pill);
  transition:
    transform 0.28s var(--ease-out),
    background-color 0.28s ease,
    box-shadow 0.28s ease;
}

.hero__primary:hover {
  color: var(--accent-contrast);
  background: var(--accent-hover);
  box-shadow: var(--shadow-md), var(--shadow-glow);
  transform: translateY(-2px);
}

.hero__primary svg {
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

.hero__secondary svg {
  transition: transform 0.28s var(--ease-out);
}

.hero__secondary:hover svg {
  transform: translateX(3px);
}

/* 头像与环绕轨道 */
.hero__object {
  position: relative;
  isolation: isolate;
  justify-self: end;
  width: 310px;
  height: 310px;
  animation: orbit-in 1.4s var(--ease-out-expo) 0.18s both;
}

/* 头像背后缓慢呼吸的光晕 */
.hero__object::before {
  position: absolute;
  inset: -22%;
  z-index: -1;
  content: '';
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--accent) 16%, transparent) 0%,
    color-mix(in srgb, var(--accent-cool) 7%, transparent) 38%,
    transparent 66%
  );
  border-radius: 50%;
  animation: breathe 7s ease-in-out infinite alternate;
}

.orbit {
  position: absolute;
  inset: 0;
  border: 1px solid var(--border-primary);
  border-radius: 50%;
}

.orbit::before {
  position: absolute;
  width: 8px;
  height: 8px;
  content: '';
  border-radius: 50%;
}

.orbit--outer {
  animation: orbit 18s linear infinite;
}

.orbit--outer::before {
  top: 28px;
  right: 52px;
  background: var(--accent);
  box-shadow: 0 0 22px var(--accent);
}

.orbit--inner {
  inset: 34px;
  border-style: dashed;
  opacity: 0.55;
  animation: orbit 26s linear infinite reverse;
}

.orbit--inner::before {
  bottom: 19px;
  left: 30px;
  background: var(--accent-cool);
}

.hero__avatar {
  position: absolute;
  inset: 76px;
  overflow: hidden;
  background: radial-gradient(circle at 35% 30%, var(--hero-orb-start), var(--hero-orb-end) 65%);
  border: 1px solid var(--border-primary);
  border-radius: 50%;
  box-shadow: var(--shadow-lg);
}

.hero__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero__note {
  position: absolute;
  font: 0.55rem/1 var(--font-mono);
  color: var(--text-muted);
  letter-spacing: 0.12em;
  transform: rotate(-20deg);
}

.hero__note--top {
  top: 18px;
  left: -4px;
}

.hero__note--bottom {
  right: -8px;
  bottom: 24px;
}

.hero__stats {
  position: absolute;
  bottom: 28px;
  left: 0;
  display: flex;
  gap: 40px;
  align-items: baseline;
  animation: rise 1s var(--ease-out-expo) 0.62s both;
}

.hero__stats div {
  display: flex;
  flex-direction: row-reverse;
  gap: 8px;
  align-items: baseline;
}

.hero__stats dd {
  font: 600 1.35rem/1 var(--font-serif);
  color: var(--text-primary);
}

.hero__stats dt {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 0.74rem;
  color: var(--text-muted);
}

.hero__stats-updated dd {
  font: 0.8rem/1 var(--font-mono);
  color: var(--text-secondary);
}

.hero__stats-updated i {
  width: 6px;
  height: 6px;
  color: var(--success);
  background: var(--success);
  border-radius: 50%;
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--success) 15%, transparent);
  animation: pulse-dot 2.4s ease-in-out infinite;
}

/* ---------- Sections ---------- */
.home-section {
  padding: 88px 0 0;
}

.section-header {
  display: flex;
  gap: 16px;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 32px;
}

.section-title {
  margin-top: 13px;
  font-size: 2.15rem;
  letter-spacing: -0.03em;
}

.section-link {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 0.84rem;
  color: var(--text-secondary);
  white-space: nowrap;
}

.section-link svg {
  color: var(--accent);
  transition: transform 0.28s var(--ease-out);
}

.section-link:hover svg {
  transform: translate(2px, -2px);
}

/* 最近文章：最新一篇通栏展示，其余两篇并排 */
.recent-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.recent-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  color: inherit;
  background: var(--surface-glass-soft);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  transition:
    border-color var(--transition-normal),
    box-shadow var(--transition-lift),
    transform var(--transition-lift);
}

.recent-card:hover {
  color: inherit;
  border-color: var(--accent-border);
  box-shadow: var(--shadow-md), var(--shadow-glow);
  transform: translateY(-4px);
}

.recent-card.is-featured {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
}

.recent-card__cover {
  position: relative;
  height: 200px;
  overflow: hidden;
  background: var(--bg-elevated);
}

.is-featured .recent-card__cover {
  height: auto;
  min-height: 320px;
}

/* 图片铺满封面区，不参与撑高卡片 */
.is-featured .recent-card__cover img {
  position: absolute;
  inset: 0;
}

.recent-card__cover::after {
  position: absolute;
  inset: 0;
  content: '';
  background: var(--cover-shade);
}

.recent-card__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: var(--cover-filter);
  transition:
    transform 0.7s ease,
    filter 0.5s ease;
}

.recent-card:hover .recent-card__cover img {
  filter: var(--cover-filter-hover);
  transform: scale(1.04);
}

.recent-card__placeholder {
  display: grid;
  place-items: center;
  height: 100%;
  font: 400 4rem/1 var(--font-serif);
  color: var(--accent);
  background: radial-gradient(circle at 30% 25%, var(--hero-orb-start), var(--hero-orb-end) 70%);
}

.recent-card__index {
  position: absolute;
  bottom: 13px;
  left: 16px;
  z-index: 1;
  font: 0.62rem/1 var(--font-mono);
  color: rgb(255 255 255 / 75%);
}

.recent-card__type {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 1;
  padding: 4px 10px;
  font-size: 0.66rem;
  color: #fff;
  background: rgb(8 9 9 / 32%);
  border: 1px solid rgb(255 255 255 / 25%);
  border-radius: var(--radius-pill);
  backdrop-filter: blur(8px);
}

.recent-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  padding: 24px;
}

.is-featured .recent-card__body {
  justify-content: center;
  padding: clamp(28px, 4vw, 44px);
}

.recent-card__kicker {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 16px;
  font: 500 0.68rem/1 var(--font-mono);
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.16em;
}

.recent-card__kicker i {
  width: 6px;
  height: 6px;
  background: var(--accent);
  border-radius: 50%;
  animation: pulse-dot 2.4s ease-in-out infinite;
}

.recent-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 10px;
  font: 0.66rem/1.4 var(--font-mono);
  color: var(--text-muted);
  letter-spacing: 0.06em;
}

.recent-card__title {
  margin-bottom: 10px;
  font-size: 1.2rem;
  line-height: 1.45;
  transition: color var(--transition-fast);
}

.is-featured .recent-card__title {
  margin-bottom: 14px;
  font-size: clamp(1.5rem, 2.6vw, 1.95rem);
  line-height: 1.35;
  letter-spacing: -0.02em;
}

.recent-card:hover .recent-card__title {
  color: var(--accent);
}

.recent-card__summary {
  display: -webkit-box;
  margin-bottom: 16px;
  overflow: hidden;
  font-size: 0.85rem;
  line-height: 1.8;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.is-featured .recent-card__summary {
  margin-bottom: 22px;
  font-size: 0.92rem;
  -webkit-line-clamp: 4;
}

.is-featured .recent-card__tags {
  margin-top: 0;
}

.recent-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin: auto 0 0;
  font-size: 0.7rem;
  color: var(--text-muted);
}

/* 话题 */
.topic-list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.topic-list .chip {
  min-height: 36px;
  padding: 6px 16px;
  font-size: 0.86rem;
  transition:
    color var(--transition-fast),
    background-color var(--transition-fast),
    border-color var(--transition-fast),
    transform 0.3s var(--ease-out-expo);
}

.topic-list .chip:hover {
  color: var(--accent);
  border-color: var(--accent-border);
  transform: translateY(-2px);
}

.topic-list .chip.is-hot {
  color: var(--text-primary);
  border-color: var(--border-primary);
}

.topic-list .chip.is-hot .chip__count {
  color: var(--accent);
}

/* 结尾 */
.closing {
  display: grid;
  grid-template-columns: 1.2fr 1fr auto;
  gap: 60px;
  align-items: end;
  margin-top: 96px;
  padding: 64px 0;
  border-top: 1px solid var(--border-primary);
  border-bottom: 1px solid var(--border-primary);
}

.closing__title {
  margin-top: 16px;
  font-size: 2.35rem;
  line-height: 1.4;
}

.closing__text {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.9;
}

@keyframes orbit {
  to {
    transform: rotate(360deg);
  }
}

@keyframes draw-line {
  from {
    transform: scaleX(0);
  }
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
    transform: scale(0.86) rotate(-12deg);
  }
}

@keyframes breathe {
  from {
    opacity: 0.55;
    transform: scale(0.94);
  }

  to {
    opacity: 1;
    transform: scale(1.06);
  }
}

@keyframes pulse-dot {
  0%,
  100% {
    box-shadow: 0 0 0 0 color-mix(in srgb, currentcolor 0%, transparent);
  }

  50% {
    box-shadow: 0 0 0 5px color-mix(in srgb, currentcolor 20%, transparent);
  }
}

/* ---------- Responsive ---------- */
@media (width <= 820px) {
  .home {
    padding-top: 24px;
  }

  .hero {
    grid-template-columns: 1fr;
    min-height: auto;
    padding: 60px 0 110px;
  }

  .hero__copy {
    padding: 0;
  }

  .hero__title {
    font-size: clamp(2.55rem, 13vw, 4.5rem);
  }

  .hero__object {
    position: absolute;
    right: 0;
    bottom: 18px;
    width: 82px;
    height: 82px;
  }

  .hero__avatar {
    inset: 11px;
  }

  .orbit--inner,
  .hero__note {
    display: none;
  }

  .hero__stats {
    gap: 22px;
    bottom: 26px;
  }

  .home-section {
    padding-top: 68px;
  }

  .recent-grid {
    grid-template-columns: 1fr;
  }

  .recent-card.is-featured {
    display: flex;
  }

  .is-featured .recent-card__cover {
    height: 220px;
    min-height: 0;
  }

  .is-featured .recent-card__body {
    padding: 24px;
  }

  .recent-card__title,
  .is-featured .recent-card__title {
    font-size: 1.22rem;
  }

  .closing {
    grid-template-columns: 1fr;
    gap: 28px;
    align-items: start;
    margin-top: 72px;
  }
}

@media (width >= 600px) and (width <= 820px) {
  .hero {
    min-height: 560px;
  }

  .hero__title {
    max-width: calc(100% - 190px);
    font-size: clamp(3.25rem, 8vw, 4rem);
  }

  .hero__subtitle {
    max-width: calc(100% - 210px);
  }

  .hero__object {
    top: 108px;
    bottom: auto;
    width: 180px;
    height: 180px;
  }

  .hero__avatar {
    inset: 44px;
  }

  .orbit--inner {
    display: block;
  }
}

@media (width <= 480px) {
  .home {
    padding: 8px 0 64px;
  }

  .hero {
    padding: 52px 0 96px;
  }

  .hero__eyebrow {
    margin-bottom: 26px;
    font-size: 0.6rem;
    letter-spacing: 0.12em;
  }

  .hero__title {
    margin-bottom: 22px;
    font-size: clamp(2.4rem, 13vw, 3.4rem);
    line-height: 1.14;
  }

  .hero__subtitle {
    margin-bottom: 28px;
    line-height: 1.8;
  }

  .hero__primary {
    gap: 24px;
  }

  .hero__object {
    bottom: 14px;
    width: 70px;
    height: 70px;
  }

  .hero__avatar {
    inset: 9px;
  }

  .hero__stats {
    gap: 16px;
  }

  .hero__stats-updated {
    display: none !important;
  }

  .home-section {
    padding-top: 56px;
  }

  .section-header {
    align-items: center;
    margin-bottom: 24px;
  }

  .section-title {
    font-size: 1.85rem;
  }

  .recent-card__cover {
    height: 190px;
  }

  .recent-card__body {
    padding: 18px;
  }

  .closing {
    margin-top: 56px;
    padding: 48px 0;
  }

  .closing__title {
    font-size: 2rem;
  }
}
</style>
