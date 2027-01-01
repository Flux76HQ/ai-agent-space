import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  use: {
    locale: 'nl-NL',
    baseURL: 'http://localhost:4198',
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  timeout: 60000,
  expect: { timeout: 15000 },
})
