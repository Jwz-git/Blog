import { copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

/**
 * GitHub Pages 没有 SPA 回退：直接访问或刷新 /Blog/articles/xxx 时会返回 404.html。
 * 构建结束后把打包好的 index.html 复制为 404.html，让这些地址也能正常打开。
 */
function spaFallback() {
  let outDir = ''
  return {
    name: 'jwz:spa-404-fallback',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      await copyFile(resolve(outDir, 'index.html'), resolve(outDir, '404.html'))
    }
  }
}

export default defineConfig({
  plugins: [vue(), spaFallback()],
  base: process.env.VITE_BASE_PATH || '/',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    port: 4000,
    open: true
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // KaTeX 只在文章含公式时按需加载，必须与 markdown-it 分开打包
          if (id.includes('katex')) return 'katex'
          if (id.includes('markdown-it') || id.includes('highlight.js')) return 'markdown'
        }
      }
    }
  },
  css: {
    devSourcemap: true
  }
})
