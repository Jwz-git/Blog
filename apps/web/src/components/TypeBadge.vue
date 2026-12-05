<template>
  <span class="type-badge" :class="{ 'type-badge--knowledge': type === '知识', 'type-badge--other': type === '其他' }">{{ type }}</span>
</template>

<script setup>
defineProps({ type: { type: String, required: true } })
</script>

<style scoped>
.type-badge {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  padding: 2px 8px;
  font-size: 0.7rem;
  font-weight: 500;
  line-height: 1.6;
  white-space: nowrap;
  color: var(--badge-essay-text);
  background: var(--badge-essay-bg);
  border-radius: var(--radius-xs);
}

.type-badge--knowledge {
  color: var(--badge-knowledge-text);
  background: var(--badge-knowledge-bg);
}

.type-badge--other {
  color: var(--text-secondary);
  background: var(--bg-surface-hover);
}
</style>
