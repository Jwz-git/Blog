<template>
  <Teleport to="body">
    <Transition name="lightbox">
      <div
        v-if="image"
        class="lightbox"
        role="dialog"
        aria-modal="true"
        :aria-label="image.alt ? `图片预览：${image.alt}` : '图片预览'"
        @click="emit('close')"
        @keydown="onKeydown"
      >
        <figure class="lightbox__figure">
          <img :src="image.src" :alt="image.alt" />
          <figcaption v-if="image.alt">{{ image.alt }}</figcaption>
        </figure>
        <button ref="closeButton" type="button" class="lightbox__close" aria-label="关闭图片预览" @click.stop="emit('close')">
          <AppIcon name="close" :size="20" />
        </button>
        <p class="lightbox__hint" aria-hidden="true">点击任意位置或按 Esc 关闭</p>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { nextTick, onUnmounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  /** { src, alt }；为 null 时关闭 */
  image: { type: Object, default: null }
})
const emit = defineEmits(['close'])

const closeButton = ref(null)
let returnFocus = null

const onKeydown = event => {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('close')
  } else if (event.key === 'Tab') {
    // 对话框里只有一个可聚焦元素，焦点停留在关闭按钮上
    event.preventDefault()
    closeButton.value?.focus()
  }
}

watch(
  () => Boolean(props.image),
  async open => {
    document.body.classList.toggle('is-locked', open)
    if (open) {
      returnFocus = document.activeElement
      await nextTick()
      closeButton.value?.focus()
    } else {
      returnFocus?.focus?.({ preventScroll: true })
      returnFocus = null
    }
  }
)

onUnmounted(() => document.body.classList.remove('is-locked'))
</script>

<style scoped>
.lightbox {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  display: grid;
  place-items: center;
  padding: 56px 24px;
  cursor: zoom-out;
  background: rgb(8 9 9 / 92%);
  backdrop-filter: blur(6px);
}

.lightbox__figure {
  display: grid;
  gap: 12px;
  justify-items: center;
  max-width: 100%;
  max-height: 100%;
}

.lightbox__figure img {
  max-width: min(1200px, 100%);
  max-height: calc(100dvh - 160px);
  object-fit: contain;
  border-radius: var(--radius-sm);
  box-shadow: 0 20px 60px rgb(0 0 0 / 45%);
}

.lightbox__figure figcaption {
  font-size: 0.85rem;
  color: rgb(255 255 255 / 75%);
  text-align: center;
}

.lightbox__close {
  position: absolute;
  top: 16px;
  right: 16px;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  color: #fff;
  background: rgb(255 255 255 / 10%);
  border-radius: 50%;
  transition: background-color var(--transition-fast);
}

.lightbox__close:hover {
  background: rgb(255 255 255 / 20%);
}

.lightbox__hint {
  position: absolute;
  bottom: 16px;
  left: 50%;
  margin: 0;
  font-size: 0.75rem;
  color: rgb(255 255 255 / 50%);
  transform: translateX(-50%);
}

.lightbox-enter-active,
.lightbox-leave-active {
  transition: opacity 0.2s ease;
}

.lightbox-enter-active img,
.lightbox-leave-active img {
  transition: transform 0.25s var(--ease-out);
}

.lightbox-enter-from,
.lightbox-leave-to {
  opacity: 0;
}

.lightbox-enter-from img,
.lightbox-leave-to img {
  transform: scale(0.96);
}
</style>
