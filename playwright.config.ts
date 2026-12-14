import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const edge =
  process.platform === 'win32' && existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 120000,
  expect: { timeout: 25000 },
  use: {
    baseURL: 'http://127.0.0.1:5181',
    viewport: { width: 1200, height: 750 },
    screenshot: 'only-on-failure',
    channel: edge ? 'msedge' : undefined,
    launchOptions: { args: edge ? ['--enable-gpu', '--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5181 --strictPort',
    url: 'http://127.0.0.1:5181',
  },
})
