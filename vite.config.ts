import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = '/absolutely-necessary-nightwolf-tracker/'

export default defineConfig({
  base,
  plugins: [vue(), tailwindcss(), VitePWA({
    registerType: 'autoUpdate',
    manifest: {
      name: 'Absolutely Necessary Nightwolf Tracker',
      short_name: 'ANNT',
      description: 'Cooldown tracker for Nightwolf chat games',
      theme_color: '#10131c',
      background_color: '#10131c',
      start_url: base,
      scope: base,
      display: 'standalone',
      icons: [{ src: `${base}icon.svg`, sizes: 'any', type: 'image/svg+xml', purpose: 'any' }]
    }
  })]
})
