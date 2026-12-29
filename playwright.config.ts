import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const port = 4173
const serverPort = 4174
const demoPort = 4175
// Come su GitHub Pages, dove l'app sta in una sottocartella
const demoBase = '/ExpenseTracker/'

const testIgnore = ['sync.spec.ts', 'demo.spec.ts', 'pwa.spec.ts']

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'it-IT',
    actionTimeout: 5000,
    trace: 'retain-on-failure'
  },
  projects: [
    // Il server conserva i dati tra i test, quindi basta provarlo in un solo formato
    { name: 'server', testMatch: ['sync.spec.ts', 'pwa.spec.ts'], use: { baseURL: `http://localhost:${serverPort}`, viewport: { width: 1440, height: 900 } } },
    { name: 'demo', testMatch: ['demo.spec.ts', 'pwa.spec.ts'], use: { baseURL: `http://localhost:${demoPort}${demoBase}`, viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', testIgnore, use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'tablet', testIgnore, use: { viewport: { width: 834, height: 1112 }, hasTouch: true } },
    { name: 'desktop', testIgnore, use: { viewport: { width: 1440, height: 900 } } }
  ],
  // Richiedono le build già pronte: npm run build, npm run build:server e, per la demo, NUXT_APP_BASE_URL=/ExpenseTracker/ npm run build:demo
  webServer: [
    {
      command: `node tests/e2e/serve.mjs ${port}`,
      port,
      reuseExistingServer: false
    },
    {
      command: `node tests/e2e/serve.mjs ${demoPort} .output-demo ${demoBase}`,
      port: demoPort,
      reuseExistingServer: false
    },
    {
      command: 'node .output-server/server/index.mjs',
      port: serverPort,
      reuseExistingServer: false,
      env: {
        PORT: String(serverPort),
        DATABASE_PATH: `${mkdtempSync(join(tmpdir(), 'expensetracker-'))}/test.sqlite`
      }
    }
  ]
})
