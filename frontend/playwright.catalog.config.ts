import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './catalog-tests',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:6007', browserName: 'chromium', reducedMotion: 'reduce' },
  webServer: {
    command: 'npm run storybook -- --host 127.0.0.1 --port 6007 --no-open',
    url: 'http://127.0.0.1:6007/iframe.html',
    reuseExistingServer: false,
    timeout: 120_000,
    env: { STORYBOOK_DISABLE_TELEMETRY: '1', CATALOG_BROWSER_TEST: '1' },
  },
})
