import { ref, watch } from 'vue'

/** 主题偏好：system（跟随系统）/ light / dark。index.html 里有同样逻辑的预渲染脚本，避免首屏闪烁。 */
const STORAGE_KEY = 'theme'
const THEME_COLORS = { dark: '#0b0c0c', light: '#f4f1e9' }
const media = matchMedia('(prefers-color-scheme: dark)')

const readPreference = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) || 'system'
  } catch {
    return 'system'
  }
}

export const theme = ref(readPreference())

function apply(preference) {
  const resolved = preference === 'dark' || (preference === 'system' && media.matches) ? 'dark' : 'light'
  document.documentElement.dataset.theme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved])
}

watch(
  theme,
  value => {
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // 隐私模式下可能无法写入，忽略即可
    }
    apply(value)
  },
  { immediate: true }
)

media.addEventListener('change', () => theme.value === 'system' && apply('system'))
