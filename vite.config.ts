import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// Dev only: with VITE_API=http, /ui/api goes to a real Talaan (TALAAN_URL, default its :8080).
// Talaan refuses cross-site writes, so the proxy presents the target's own Origin. Production
// needs none of this: Talaan serves the built files on the same origin.
const talaan = process.env.TALAAN_URL ?? 'http://127.0.0.1:8080'

// Served by Talaan at /ui, same origin as the API.
export default defineConfig({
  base: '/ui/',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { assetsInlineLimit: 0 }, // CSP: no data: URIs
  server: {
    proxy: {
      '/ui/api': {
        target: talaan,
        configure: (proxy) =>
          proxy.on('proxyReq', (req) => {
            if (req.getHeader('origin')) req.setHeader('origin', new URL(talaan).origin)
          }),
      },
    },
  },
})
