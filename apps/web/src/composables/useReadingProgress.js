import { nextTick, onMounted, onUnmounted, ref, toValue, watch } from 'vue'

/**
 * 阅读进度与当前章节。
 * - progress：正文读到的百分比（0–100）
 * - activeId：视口顶部附近的最后一个标题，用于高亮目录
 */
export function useReadingProgress(target, headings) {
  const progress = ref(0)
  const activeId = ref('')
  let frame = 0
  let resizeObserver = null
  let headingElements = []

  function measure() {
    frame = 0
    const element = toValue(target)
    if (!element) {
      progress.value = 0
      return
    }
    const top = element.getBoundingClientRect().top + window.scrollY
    const start = Math.max(0, top - 120)
    const end = Math.max(start + 1, top + element.offsetHeight - window.innerHeight * 0.72)
    progress.value = Math.min(100, Math.max(0, ((window.scrollY - start) / (end - start)) * 100))

    let current = headingElements[0]?.id || ''
    for (const heading of headingElements) {
      if (heading.getBoundingClientRect().top > 120) break
      current = heading.id
    }
    activeId.value = current
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(measure)
  }

  watch(
    () => toValue(headings),
    async list => {
      await nextTick()
      headingElements = (list || []).map(heading => document.getElementById(heading.id)).filter(Boolean)
      schedule()
    },
    { immediate: true }
  )

  watch(
    () => toValue(target),
    element => {
      resizeObserver?.disconnect()
      // 图片懒加载、公式渲染都会改变正文高度
      if (element && typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(schedule)
        resizeObserver.observe(element)
      }
      schedule()
    }
  )

  onMounted(() => {
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    schedule()
  })

  onUnmounted(() => {
    cancelAnimationFrame(frame)
    resizeObserver?.disconnect()
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
  })

  return { progress, activeId, update: schedule }
}
