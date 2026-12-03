<template>
  <a class="skip-link" href="#main" @click.prevent="focusMain">跳到正文</a>
  <NavBar />
  <main id="main" ref="mainElement" class="site-main" tabindex="-1">
    <RouterView v-slot="{ Component, route }">
      <Transition name="page">
        <component :is="Component" :key="route.path" />
      </Transition>
    </RouterView>
  </main>
  <SiteFooter v-if="!route.meta.fullWidth" />
  <MusicPlayer />
</template>

<script setup>
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import NavBar from './components/NavBar.vue'
import SiteFooter from './components/SiteFooter.vue'
import MusicPlayer from './components/MusicPlayer.vue'
import { useSeo } from './composables/useSeo.js'

const route = useRoute()
const mainElement = ref(null)

const focusMain = () => {
  mainElement.value?.focus({ preventScroll: true })
  mainElement.value?.scrollIntoView()
}

useSeo()
</script>
