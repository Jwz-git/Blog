/**
 * v-reveal：元素第一次进入视口时淡入上移（样式见 styles/base.css）。
 *
 * - 同一批进入视口的元素按位置先后依次出现，每个间隔 STEP 毫秒；
 * - 绑定值是额外的延迟（毫秒），例如 v-reveal="120"；
 * - 用户开启「减少动态效果」或浏览器不支持 IntersectionObserver 时直接显示。
 *
 * 状态写在 data-reveal 上：pending（等待进入视口）→ in（播放动画）→ done（动画结束，不再影响样式）。
 */
const STEP = 70
const MAX_STEPS = 6

let observer = null

const canAnimate = () =>
  typeof IntersectionObserver !== 'undefined' &&
  !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function finish(element) {
  element.dataset.reveal = 'done'
  element.style.removeProperty('--reveal-delay')
  element.removeEventListener('animationend', onAnimationDone)
  element.removeEventListener('animationcancel', onAnimationDone)
}

function onAnimationDone(event) {
  // 子元素自己的动画也会冒泡上来，只处理本元素的进场动画
  if (event.target === event.currentTarget && event.animationName === 'reveal-in') finish(event.currentTarget)
}

function show(entries) {
  const visible = entries
    .filter(entry => entry.isIntersecting)
    .sort(
      (a, b) =>
        a.boundingClientRect.top - b.boundingClientRect.top ||
        a.boundingClientRect.left - b.boundingClientRect.left
    )

  visible.forEach((entry, index) => {
    const element = entry.target
    observer.unobserve(element)
    const delay = Number(element.dataset.revealDelay || 0) + Math.min(index, MAX_STEPS) * STEP
    element.style.setProperty('--reveal-delay', `${delay}ms`)
    element.addEventListener('animationend', onAnimationDone)
    element.addEventListener('animationcancel', onAnimationDone)
    element.dataset.reveal = 'in'
  })
}

export const reveal = {
  // 在元素插入页面之前就设为 pending，避免先闪现一下再隐藏
  created(element, binding) {
    if (!canAnimate()) {
      element.dataset.reveal = 'done'
      return
    }
    element.dataset.reveal = 'pending'
    if (binding.value) element.dataset.revealDelay = String(binding.value)
  },
  mounted(element) {
    if (element.dataset.reveal !== 'pending') return
    observer ||= new IntersectionObserver(show, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 })
    observer.observe(element)
  },
  beforeUnmount(element) {
    observer?.unobserve(element)
    element.removeEventListener('animationend', onAnimationDone)
    element.removeEventListener('animationcancel', onAnimationDone)
  }
}
