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
  transform-origin: left center;
  animation: header-line 0.9s var(--ease-out-expo) both;
}

.page-header__title {
  margin-bottom: 10px;
  font-size: clamp(2.2rem, 5vw, 2.65rem);
  font-weight: 700;
  letter-spacing: -0.04em;
  animation: header-rise 0.9s var(--ease-out-expo) 0.06s both;
}

.page-header__desc {
  max-width: 620px;
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-muted);
  animation: header-rise 0.9s var(--ease-out-expo) 0.14s both;
}

@keyframes header-line {
  from {
    transform: scaleX(0);
  }
}

@keyframes header-rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
</style>
