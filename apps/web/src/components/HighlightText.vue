<template>
  <template v-for="(part, index) in parts" :key="index">
    <mark v-if="part.match" class="search-hit">{{ part.text }}</mark>
    <template v-else>{{ part.text }}</template>
  </template>
</template>

<script setup>
import { computed } from 'vue'
import { splitHighlight } from '../utils/format.js'

const props = defineProps({
  text: { type: String, default: '' },
  terms: { type: Array, default: () => [] }
})

const parts = computed(() => splitHighlight(props.text, props.terms))
</script>

<style scoped>
.search-hit {
  padding: 0 1px;
  color: inherit;
  background: var(--accent-muted);
  border-radius: 2px;
  box-shadow: inset 0 -1px 0 var(--accent-border);
}
</style>
