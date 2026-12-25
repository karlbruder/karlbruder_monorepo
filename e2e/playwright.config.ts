import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testIgnore: '**/seed.spec.ts',
  fullyParallel: true,
  timeout: 120000,
  expect: { timeout: 15000 },
  retries: 0,
  reporter: [['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:5174',
    locale: 'pt-BR',
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://localhost:5174', localStorage: [{ name: 'registrationLanguage', value: 'pt' }] }],
    },
    trace: 'retain-on-failure',
  },
})
