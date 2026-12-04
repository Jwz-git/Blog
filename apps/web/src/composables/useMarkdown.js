import { shallowRef, toValue, watch } from 'vue'
import { isMathReady, loadMath, needsMath, renderMarkdown } from '../utils/markdown.js'

/**
 * 把 Markdown 渲染成 { html, headings }。
 * 正文含公式时先按普通文本显示，KaTeX 按需加载完成后再重新渲染一次。
 * options.resolveImage 用来替换图片地址；它依赖的数据变化时（例如写作台的本地图片读取完成），
 * 通过 options.refreshOn 返回一个会随之变化的值，触发重新渲染。
 */
export function useMarkdown(source, options = {}) {
  const result = shallowRef({ html: '', headings: [] })

  watch(
    [() => toValue(source) || '', () => options.refreshOn?.()],
    async ([markdown]) => {
      result.value = renderMarkdown(markdown, options)
      if (!needsMath(markdown) || isMathReady()) return
      await loadMath().catch(error => console.warn('公式渲染组件加载失败', error))
      if (isMathReady() && markdown === (toValue(source) || '')) result.value = renderMarkdown(markdown, options)
    },
    { immediate: true }
  )

  return result
}
