<template>
  <div class="page">
    <div class="container not-found">
      <p class="eyebrow">PAGE NOT FOUND</p>
      <div class="not-found__mark">
        <span class="not-found__orbit" aria-hidden="true"></span>
        <h1 class="not-found__code text-gradient">404</h1>
      </div>
      <p class="not-found__title">这个页面走丢了</p>
      <p class="not-found__desc">
        你访问的地址 <code>{{ route.fullPath }}</code> 不存在，可能已经被移除，或者链接有误。
      </p>
      <div class="not-found__actions">
        <RouterLink to="/" class="btn btn--primary">返回首页</RouterLink>
        <RouterLink to="/articles" class="btn">浏览全部文章</RouterLink>
      </div>

      <section v-if="recent.length" class="not-found__recent" aria-labelledby="not-found-recent">
        <h2 id="not-found-recent" class="eyebrow">或者读读最近写的</h2>
        <ul>
          <li v-for="article in recent" :key="article.slug" v-reveal>
            <RouterLink :to="`/articles/${article.slug}`">
              <span class="not-found__recent-title">{{ article.title }}</span>
              <time :datetime="article.date">{{ formatDate(article.date) }}</time>
            </RouterLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { publishedArticles } from '../composables/useManagedArticles.js'
import { formatDate } from '../utils/format.js'

const route = useRoute()
const recent = computed(() => publishedArticles.value.slice(0, 3))
</script>

<style scoped>
.not-found {
  max-width: 600px;
  padding-block: clamp(24px, 6vw, 64px);
  text-align: center;
}

/* 容器和轨道一样高，数字落在圈内，不会压到上下的文字 */
.not-found__mark {
  --orbit-size: clamp(168px, 40vw, 232px);

  position: relative;
  display: grid;
  place-items: center;
  height: var(--orbit-size);
  margin: 14px 0 18px;
}

/* 数字背后的一圈轨道和一颗绕行的小星 */
.not-found__orbit {
  position: absolute;
  width: var(--orbit-size);
  aspect-ratio: 1;
  border: 1px dashed var(--border-primary);
  border-radius: 50%;
  animation: not-found-orbit 16s linear infinite;
}

.not-found__orbit::before {
  position: absolute;
  top: 12%;
  right: 10%;
  width: 8px;
  height: 8px;
  content: '';
  background: var(--accent);
  border-radius: 50%;
  box-shadow: 0 0 16px var(--accent);
}

.not-found__code {
  position: relative;
  font-size: clamp(4.4rem, 16vw, 7.6rem);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: -0.06em;
  animation: not-found-float 5s ease-in-out infinite;
}

@keyframes not-found-orbit {
  to {
    transform: rotate(360deg);
  }
}

@keyframes not-found-float {
  50% {
    transform: translateY(-8px);
  }
}

.not-found__title {
  margin-bottom: 12px;
  font-family: var(--font-serif);
  font-size: 1.4rem;
  font-weight: 600;
  color: var(--text-primary);
}

.not-found__desc {
  margin-bottom: 32px;
  font-size: 0.92rem;
}

.not-found__desc code {
  padding: 1px 6px;
  font: 0.85em var(--font-mono);
  color: var(--inline-code-text);
  overflow-wrap: anywhere;
  background: var(--inline-code-bg);
  border-radius: var(--radius-xs);
}

.not-found__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
}

.not-found__recent {
  margin-top: 56px;
  text-align: left;
}

.not-found__recent h2 {
  margin-bottom: 14px;
  text-align: center;
}

.not-found__recent ul {
  display: grid;
  border-top: 1px solid var(--border-subtle);
}

.not-found__recent a {
  display: flex;
  gap: 16px;
  align-items: baseline;
  justify-content: space-between;
  padding: 14px 4px;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-subtle);
  transition:
    color var(--transition-fast),
    padding var(--transition-lift);
}

.not-found__recent a:hover {
  padding-left: 12px;
  color: var(--accent);
}

.not-found__recent-title {
  min-width: 0;
  overflow: hidden;
  font-size: 0.95rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.not-found__recent time {
  flex: 0 0 auto;
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
}
</style>
