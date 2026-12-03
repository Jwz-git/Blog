<template>
  <div ref="root" class="article-content is-zoomable" @click="onClick" v-html="html"></div>
  <ImageLightbox :image="preview" @close="preview = null" />
</template>

<script setup>
import { onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ImageLightbox from '../ImageLightbox.vue'
import { copyText } from '../../utils/clipboard.js'
import '../../styles/prose.css'
import '../../styles/highlight.css'

defineProps({ html: { type: String, required: true } })

const router = useRouter()
const root = ref(null)
const preview = ref(null)
const timers = new Map()

defineExpose({ root })

/* 代码块复制：按钮由 Markdown 渲染器生成，这里统一用事件委托处理 */
async function copyCode(button) {
  const code = button.closest('.code-block')?.querySelector('pre code')
  const copied = await copyText(code?.textContent ?? '')
  const label = button.querySelector('span')
  button.classList.toggle('is-copied', copied)
  button.classList.toggle('is-failed', !copied)
  if (label) label.textContent = copied ? '已复制' : '复制失败'
  button.setAttribute('aria-label', copied ? '已复制到剪贴板' : '复制失败，请手动选择代码')
  clearTimeout(timers.get(button))
  timers.set(
    button,
    setTimeout(() => {
      button.classList.remove('is-copied', 'is-failed')
      if (label) label.textContent = '复制'
      button.setAttribute('aria-label', '复制代码')
      timers.delete(button)
    }, 2000)
  )
}

/* 站内链接交给路由处理，避免整页刷新 */
function routeInternalLink(event, link) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return
  const url = new URL(link.href, location.href)
  if (url.origin !== location.origin) return
  const base = import.meta.env.BASE_URL
  if (!url.pathname.startsWith(base) || /\.[a-z0-9]+$/i.test(url.pathname)) return
  event.preventDefault()
  router.push(`/${url.pathname.slice(base.length)}${url.search}${url.hash}`)
}

function onClick(event) {
  const target = event.target instanceof Element ? event.target : null
  if (!target) return
  const copyButton = target.closest('[data-copy-code]')
  if (copyButton) {
    copyCode(copyButton)
    return
  }
  const link = target.closest('a[href]')
  if (link) {
    routeInternalLink(event, link)
    return
  }
  if (target.tagName === 'IMG') preview.value = { src: target.currentSrc || target.src, alt: target.alt }
}

onUnmounted(() => timers.forEach(clearTimeout))
</script>
