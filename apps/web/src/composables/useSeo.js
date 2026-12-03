import { watch } from 'vue'
import { useRoute } from 'vue-router'
import { publishedArticles } from './useManagedArticles.js'
import { absoluteUrl, pageTitle, site } from '../config/site.js'

function setMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!content) {
    element?.remove()
    return
  }
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

function setCanonical(href) {
  let link = document.head.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'canonical'
    document.head.appendChild(link)
  }
  link.href = href
}

function setJsonLd(data) {
  document.getElementById('article-jsonld')?.remove()
  if (!data) return
  const script = document.createElement('script')
  script.id = 'article-jsonld'
  script.type = 'application/ld+json'
  script.textContent = JSON.stringify(data)
  document.head.appendChild(script)
}

/** 根据当前路由同步页面标题、描述、Open Graph、canonical 与文章结构化数据。 */
export function useSeo() {
  const route = useRoute()

  watch(
    () => [route.fullPath, publishedArticles.value],
    () => {
      const article =
        route.name === 'ArticleDetail' ? publishedArticles.value.find(item => item.slug === route.params.slug) : null
      const missing = route.name === 'ArticleDetail' && !article
      const title = article
        ? pageTitle(article.title)
        : missing
          ? pageTitle('文章不存在')
          : route.meta.fullTitle || pageTitle(route.meta.title)
      const description = article?.summary || route.meta.description || site.description
      const url = absoluteUrl(route.path)
      const image = absoluteUrl(article?.cover || site.avatar)

      document.title = title
      setMeta('name', 'description', description)
      setMeta('name', 'robots', route.meta.noindex || missing ? 'noindex' : '')
      setMeta('property', 'og:site_name', site.name)
      setMeta('property', 'og:type', article ? 'article' : 'website')
      setMeta('property', 'og:title', title)
      setMeta('property', 'og:description', description)
      setMeta('property', 'og:url', url)
      setMeta('property', 'og:image', image)
      setMeta('property', 'article:published_time', article?.date)
      setMeta('property', 'article:modified_time', article?.updated)
      setCanonical(url)
      setJsonLd(
        article && {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: article.title,
          description: article.summary,
          datePublished: article.date,
          dateModified: article.updated,
          keywords: article.tags.join(', '),
          inLanguage: 'zh-CN',
          image,
          url,
          mainEntityOfPage: url,
          author: { '@type': 'Person', name: site.author }
        }
      )
    },
    { immediate: true }
  )
}
