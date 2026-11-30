import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// Dev only: with VITE_API=http, /ui/api goes to a real Talaan (TALAAN_URL, default its :8080).
// Talaan refuses cross-site writes, so the proxy presents the target's own Origin, but only for
// requests from this dev server's own pages. A foreign Origin passes through and Talaan refuses it
// (otherwise any site could sign a developer in: login CSRF). Production needs none of this.
const talaan = process.env.TALAAN_URL ?? 'http://127.0.0.1:8080'

// Served by Talaan at /ui, same origin as the API.
export default defineConfig({
  base: '/ui/',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { assetsInlineLimit: 0 }, // CSP: no data: URIs
  server: {
    host: 'localhost', // never 0.0.0.0: the proxy would expose a real Talaan to the network
    // Vite's host check (allowedHosts) stops DNS rebinding to this proxy: never set it to true.
    proxy: {
      '/ui/api': {
        target: talaan,
        configure: (proxy) =>
          proxy.on('proxyReq', (out, incoming) => {
            const origin = incoming.headers.origin
            if (origin && origin === `http://${incoming.headers.host}`) out.setHeader('origin', new URL(talaan).origin)
          }),
      },
    },
  },
})
