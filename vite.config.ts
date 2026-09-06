import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'
import UnoCSS from 'unocss/vite'
import presetUno from '@unocss/preset-uno'
import presetAttributify from '@unocss/preset-attributify'
import transformerDirectives from '@unocss/transformer-directives'
import { resolve } from 'node:path'

const API_TARGET = process.env.API_TARGET ?? 'http://localhost:3001'

export default defineConfig({
  plugins: [
    solid(),
    UnoCSS({
      presets: [presetUno(), presetAttributify()],
      transformers: [transformerDirectives()],
      preflights: [
        {
          layer: 'overflow-guard',
          getCSS: () => `
            html, body { max-width: 100%; overflow-x: clip; }
            img, video, svg, canvas, iframe, embed, object { max-width: 100%; }
            :where(p, h1, h2, h3, h4, h5, h6, span, a, li, td, th) { overflow-wrap: break-word; }
          `,
        },
      ],
    }),
  ],
  resolve: {
    alias: { '~': resolve(__dirname, 'src') },
    conditions: ['browser', 'development', 'module'],
    extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
  },
  server: {
    port: Number(process.env.PORT ?? 3000),
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
      '/food': { target: API_TARGET, changeOrigin: true },
      '/t': { target: API_TARGET, changeOrigin: true },
    },
  },
  build: {
    target: 'esnext',
    sourcemap: false,
  },
})
