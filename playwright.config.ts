import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'real/**', // the real-server suite has its own config (playwright.real.config.ts)
  workers: 2, // WSL memory
  use: { baseURL: 'http://127.0.0.1:4173', reducedMotion: 'reduce' },
  webServer: { command: 'node e2e/serve.mjs', url: 'http://127.0.0.1:4173/ui/', reuseExistingServer: false },
})
