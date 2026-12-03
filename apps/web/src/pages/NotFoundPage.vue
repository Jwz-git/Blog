<template>
  <div class="page">
    <div class="container not-found">
      <p class="eyebrow">PAGE NOT FOUND</p>
      <h1 class="not-found__code">404</h1>
      <p class="not-found__title">这个页面走丢了</p>
      <p class="not-found__desc">
        你访问的地址 <code>{{ route.fullPath }}</code> 不存在，可能已经被移除，或者链接有误。
      </p>
      <div class="not-found__actions">
        <RouterLink to="/" class="btn btn--primary">返回首页</RouterLink>
        <RouterLink to="/articles" class="btn">浏览全部文章</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useRoute } from 'vue-router'

const route = useRoute()
</script>

<style scoped>
.not-found {
  max-width: 600px;
  padding-block: clamp(24px, 6vw, 64px);
  text-align: center;
}

.not-found__code {
  margin: 18px 0 8px;
  font-size: clamp(5rem, 18vw, 8.5rem);
  font-weight: 900;
  line-height: 1;
  color: var(--accent);
  letter-spacing: -0.06em;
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
</style>
