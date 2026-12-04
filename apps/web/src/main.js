import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import { reveal } from './directives/reveal.js'
import { spotlight } from './directives/spotlight.js'
import './styles/tokens.css'
import './styles/base.css'

createApp(App).use(router).directive('reveal', reveal).directive('spotlight', spotlight).mount('#app')
