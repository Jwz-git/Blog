import { shallowRef, toValue, watch } from 'vue'
import { loadImages } from '../utils/imageStore.js'

/** 读取本地发布记录的图片，离开页面或切换文章时释放其对象 URL。 */
export function useArticleImages(article) {
  const urls = shallowRef(new Map())

  watch(
    () => toValue(article)?.recordId,
    async (recordId, _, onCleanup) => {
      if (!recordId) return
      const localUrls = new Map()
      let active = true
      onCleanup(() => {
        active = false
        for (const url of localUrls.values()) URL.revokeObjectURL(url)
        urls.value = new Map()
      })

      const images = await loadImages(recordId)
      if (!active) return
      for (const image of images) {
        const path = `/image/${image.name}`
        if (!localUrls.has(path)) localUrls.set(path, URL.createObjectURL(image.blob))
      }
      urls.value = localUrls
    },
    { immediate: true }
  )

  const resolveImage = path => {
    try {
      return urls.value.get(path) || urls.value.get(decodeURI(path))
    } catch {
      return undefined
    }
  }

  return { resolveImage, refreshOn: () => urls.value }
}
