/**
 * v-spotlight：鼠标在卡片上移动时，把指针位置写进 --spot-x / --spot-y，
 * 由 styles/base.css 里的 [data-spotlight]::before 画出一圈跟随鼠标的柔光。
 * 只响应鼠标，触屏上不显示。
 */
function onPointerMove(event) {
  if (event.pointerType !== 'mouse') return
  const element = event.currentTarget
  const rect = element.getBoundingClientRect()
  element.style.setProperty('--spot-x', `${Math.round(event.clientX - rect.left)}px`)
  element.style.setProperty('--spot-y', `${Math.round(event.clientY - rect.top)}px`)
}

export const spotlight = {
  mounted(element) {
    element.dataset.spotlight = ''
    element.addEventListener('pointermove', onPointerMove, { passive: true })
  },
  beforeUnmount(element) {
    element.removeEventListener('pointermove', onPointerMove)
  }
}
