import { defineConfig } from '@playwright/test'

// The UI (production build, real API client) against a running Talaan with the demo seed
// (e2e/seed). serve.mjs serves dist/ and forwards /ui/api to TALAAN_URL. CI runs this only once
// Talaan answers /ui/api (see the real-server job in .github/workflows/ci.yml).
export default defineConfig({
  testDir: 'e2e/real',
  workers: 1, // the tests change passwords: run them in order against one server
  fullyParallel: false,
  // REAL_BASE_URL: Talaan serves the UI itself ([web] ui = "tailwind"), so test it directly (CI);
  // otherwise serve.mjs serves dist/ and forwards /ui/api to TALAAN_URL (local development).
  use: { baseURL: process.env.REAL_BASE_URL ?? 'http://127.0.0.1:4173', reducedMotion: 'reduce', trace: 'retain-on-failure' },
  webServer: process.env.REAL_BASE_URL
    ? undefined
    : { command: 'node e2e/serve.mjs', url: 'http://127.0.0.1:4173/ui/', reuseExistingServer: false },
})
