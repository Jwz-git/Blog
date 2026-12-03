<template>
  <header class="page-header">
    <p v-if="eyebrow" class="eyebrow page-header__eyebrow"><span aria-hidden="true"></span>{{ eyebrow }}</p>
    <h1 class="page-header__title">{{ title }}</h1>
    <p v-if="description || $slots.default" class="page-header__desc">
      <slot>{{ description }}</slot>
    </p>
  </header>
</template>

<script setup>
defineProps({
  eyebrow: { type: String, default: '' },
  title: { type: String, required: true },
  description: { type: String, default: '' }
})
</script>

<style scoped>
.page-header {
  margin-bottom: clamp(30px, 5vw, 44px);
}

.page-header__eyebrow {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 18px;
}

.page-header__eyebrow span {
  width: 28px;
  height: 1px;
  background: var(--accent);
}

.page-header__title {
  margin-bottom: 10px;
  font-size: clamp(2.2rem, 5vw, 2.65rem);
  font-weight: 700;
  letter-spacing: -0.04em;
}

.page-header__desc {
  max-width: 620px;
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-muted);
}
</style>
