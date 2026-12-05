<template>
  <img
    :src="resolveImage(article.cover) || assetUrl(article.cover)"
    alt=""
    loading="lazy"
    decoding="async"
    :style="{ objectPosition: article.coverPosition || 'center' }"
  />
</template>

<script setup>
import { useArticleImages } from '../../composables/useArticleImages.js'
import { assetUrl } from '../../utils/assets.js'

const props = defineProps({ article: { type: Object, required: true } })
const { resolveImage } = useArticleImages(() => props.article)
</script>
