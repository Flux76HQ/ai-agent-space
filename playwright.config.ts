import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  use: {
    baseURL: 'http://127.0.0.1:4198',
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  timeout: 60000,
  expect: { timeout: 15000 },
  webServer: { command: 'npm run preview -- --port 4198 --strictPort', url: 'http://127.0.0.1:4198' },
})
