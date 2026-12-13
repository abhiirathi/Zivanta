import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Public address the iPhone profile points at. On Vercel this is the production domain.
const APP_ORIGIN =
  process.env.VITE_PUBLIC_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://zivanta-nine.vercel.app')

/**
 * Builds /downloads/zivanta.mobileconfig: an iOS configuration profile holding one Web Clip.
 * Tapping the link downloads it; once installed from Settings, Zivanta sits on the Home Screen
 * and opens full screen, with no Share → Add to Home Screen needed.
 */
function iosProfile(): Plugin {
  return {
    name: 'zivanta-ios-profile',
    apply: 'build',
    generateBundle() {
      const icon = readFileSync('public/apple-touch-icon.png').toString('base64').replace(/(.{68})/g, '$1\n')
      const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>
      <key>IgnoreManifestScope</key>
      <true/>
      <key>Icon</key>
      <data>
${icon}
      </data>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>Zivanta</string>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${APP_ORIGIN}/</string>
      <key>PayloadDisplayName</key>
      <string>Zivanta Clinic</string>
      <key>PayloadDescription</key>
      <string>Adds the Zivanta Clinic app to the Home Screen.</string>
      <key>PayloadIdentifier</key>
      <string>clinic.zivanta.webclip</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>44326BF5-B01F-4099-8F01-D50812FA8327</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>Zivanta Clinic</string>
  <key>PayloadDescription</key>
  <string>Installs the Zivanta Clinic app on this iPhone or iPad. Remove it any time from Settings → General → VPN &amp; Device Management.</string>
  <key>PayloadOrganization</key>
  <string>Zivanta Clinic</string>
  <key>PayloadIdentifier</key>
  <string>clinic.zivanta.app</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>977FB55F-5508-4040-A223-AB0C7A75F9A4</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`
      this.emitFile({ type: 'asset', fileName: 'downloads/zivanta.mobileconfig', source: plist })
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    iosProfile(),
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
