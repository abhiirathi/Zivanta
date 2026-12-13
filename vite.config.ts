import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Zivanta Clinic',
        short_name: 'Zivanta',
        description: 'Zivanta dental, derma and hair clinic: patients, billing, inventory and daily statistics.',
        start_url: '/dashboard',
        scope: '/',
        display: 'standalone',
        lang: 'en-IN',
        categories: ['medical', 'business', 'productivity'],
        prefer_related_applications: false,
        orientation: 'portrait',
        background_color: '#f6f5f1',
        theme_color: '#0e5a4f',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/downloads\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // never cache API calls: clinic data must always be live
        runtimeCaching: [],
      },
    }),
  ],
})
