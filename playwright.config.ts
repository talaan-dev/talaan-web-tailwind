import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  workers: 2, // WSL memory
  use: { baseURL: 'http://127.0.0.1:4173', reducedMotion: 'reduce' },
  webServer: { command: 'node e2e/serve.mjs', url: 'http://127.0.0.1:4173/ui/', reuseExistingServer: false },
})
