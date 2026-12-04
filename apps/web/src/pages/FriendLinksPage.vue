<template>
  <div class="page">
    <div class="container">
      <PageHeader eyebrow="FRIENDS" title="友链" description="朋友们的博客，每一个都值得点进去逛逛。" />

      <ul class="friend-grid">
        <li v-for="link in friendLinks" :key="link.url" v-reveal>
          <a v-spotlight :href="link.url" target="_blank" rel="noopener noreferrer" class="friend-card">
            <img class="friend-card__avatar" :src="link.avatar" alt="" loading="lazy" decoding="async" width="56" height="56" />
            <span class="friend-card__info">
              <span class="friend-card__name">{{ link.name }}</span>
              <span class="friend-card__desc">{{ link.description }}</span>
              <span class="friend-card__host">{{ hostOf(link.url) }}</span>
            </span>
            <AppIcon class="friend-card__arrow" name="arrow-up-right" :size="16" />
          </a>
        </li>
      </ul>

      <section v-reveal class="exchange" aria-labelledby="exchange-title">
        <div class="exchange__intro">
          <h2 id="exchange-title">交换友链</h2>
          <p>
            欢迎互换友链！在 GitHub 上提一个 Issue，写明博客名称、地址、一句话介绍和头像链接就好，我看到后会尽快添加。
          </p>
          <a class="btn btn--primary" :href="issueUrl" target="_blank" rel="noopener noreferrer">
            <AppIcon name="github" :size="16" />
            提交友链申请
          </a>
        </div>

        <div class="exchange__info">
          <h3>本站信息</h3>
          <dl>
            <div v-for="item in siteInfo" :key="item.label">
              <dt>{{ item.label }}</dt>
              <dd>
                <span>{{ item.value }}</span>
                <button type="button" :aria-label="`复制${item.label}`" @click="copy(item)">
                  <AppIcon :name="copied === item.label ? 'check' : 'copy'" :size="14" />
                </button>
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { onUnmounted, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import PageHeader from '../components/PageHeader.vue'
import { friendLinks } from '../data/friendlink.js'
import { absoluteUrl, site, siteUrl } from '../config/site.js'
import { copyText } from '../utils/clipboard.js'

const hostOf = url => new URL(url).host

const siteInfo = [
  { label: '名称', value: site.name },
  { label: '地址', value: siteUrl() },
  { label: '介绍', value: site.tagline },
  { label: '头像', value: absoluteUrl(site.avatar) }
]

const issueBody = ['博客名称：', '博客地址：', '一句话介绍：', '头像链接：'].join('\n')
const issueUrl = `${site.repository}/issues/new?${new URLSearchParams({ title: '友链申请', body: issueBody })}`

const copied = ref('')
let timer = 0
async function copy(item) {
  if (!(await copyText(item.value))) return
  copied.value = item.label
  clearTimeout(timer)
  timer = setTimeout(() => (copied.value = ''), 1600)
}
onUnmounted(() => clearTimeout(timer))
</script>

<style scoped>
.friend-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.friend-card {
  position: relative;
  display: flex;
  gap: 16px;
  align-items: center;
  height: 100%;
  padding: 20px;
  color: inherit;
  background: var(--surface-glass-soft);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  transition:
    border-color var(--transition-normal),
    box-shadow var(--transition-lift),
    transform var(--transition-lift);
}

.friend-card:hover {
  color: inherit;
  border-color: var(--accent-border);
  box-shadow: var(--shadow-md), var(--shadow-glow);
  transform: translateY(-4px);
}

.friend-card__avatar {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  object-fit: cover;
  background: var(--bg-elevated);
  border: 1px solid var(--border-primary);
  border-radius: 50%;
  transition:
    transform 0.6s var(--ease-spring),
    border-color var(--transition-normal),
    box-shadow var(--transition-normal);
}

.friend-card:hover .friend-card__avatar {
  border-color: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-muted);
  transform: scale(1.06) rotate(-6deg);
}

.friend-card__info {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.friend-card__name {
  font-family: var(--font-serif);
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--text-primary);
  transition: color var(--transition-fast);
}

.friend-card:hover .friend-card__name {
  color: var(--accent);
}

.friend-card__desc {
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.friend-card__host {
  overflow: hidden;
  font: 0.7rem var(--font-mono);
  color: var(--text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.friend-card__arrow {
  position: absolute;
  top: 16px;
  right: 16px;
  color: var(--text-muted);
  transition:
    color var(--transition-fast),
    transform var(--transition-fast);
}

.friend-card:hover .friend-card__arrow {
  color: var(--accent);
  transform: translate(2px, -2px);
}

/* 交换友链 */
.exchange {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 40px;
  margin-top: 64px;
  padding: 36px;
  background: var(--bg-surface);
  border: 1px dashed var(--border-primary);
  border-radius: var(--radius-lg);
}

.exchange h2 {
  margin-bottom: 12px;
  font-size: 1.35rem;
}

.exchange__intro p {
  margin-bottom: 24px;
  font-size: 0.9rem;
  line-height: 1.9;
}

.exchange__info h3 {
  margin-bottom: 12px;
  font: 500 0.68rem/1 var(--font-mono);
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.18em;
}

.exchange__info dl {
  display: grid;
  gap: 2px;
}

.exchange__info dl > div {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-subtle);
}

.exchange__info dt {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.exchange__info dd {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
  font: 0.8rem var(--font-mono);
  color: var(--text-secondary);
}

.exchange__info dd span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.exchange__info dd button {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 28px;
  height: 28px;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
}

.exchange__info dd button:hover {
  color: var(--accent);
  background: var(--accent-muted);
}

@media (width <= 768px) {
  .exchange {
    grid-template-columns: 1fr;
    gap: 32px;
    padding: 26px 22px;
  }
}

@media (width <= 400px) {
  .friend-grid {
    grid-template-columns: 1fr;
  }
}
</style>
