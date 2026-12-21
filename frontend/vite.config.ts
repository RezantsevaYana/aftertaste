import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import type { Plugin as PostcssPlugin } from 'postcss'

// На сенсорном экране :hover «залипает» после нажатия. Все такие стили, включая библиотечные,
// оставляем только устройствам, где есть наведение; отдельно оборачивать их в SCSS не нужно.
const hoverOnlyWithPointer: PostcssPlugin = {
  postcssPlugin: 'hover-only-with-pointer',
  Once(root, { AtRule }) {
    root.walkRules(/:hover/, (rule) => {
      for (let parent = rule.parent; parent; parent = parent.parent as typeof parent) {
        if (parent.type === 'atrule' && /hover:\s*hover/.test((parent as InstanceType<typeof AtRule>).params)) return
      }
      const hover = rule.selectors.filter(selector => selector.includes(':hover'))
      const other = rule.selectors.filter(selector => !selector.includes(':hover'))
      const media = new AtRule({ name: 'media', params: '(hover: hover)', source: rule.source })
      media.append(rule.clone({ selectors: hover }))
      if (other.length) {
        rule.selectors = other
        rule.after(media)
      } else rule.replaceWith(media)
    })
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    postcss: { plugins: [hoverOnlyWithPointer] },
  },
  server: {
    proxy: {
      '/api': process.env.AFTERTASTE_API_PROXY || 'http://localhost:3000',
    },
  },
})
