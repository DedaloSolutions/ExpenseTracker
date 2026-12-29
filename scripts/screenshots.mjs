// Rifà le immagini del README partendo dalla demo.
// Prima: NUXT_APP_BASE_URL=/ npm run build:demo
import { spawn } from 'node:child_process'
import { chromium } from '@playwright/test'

const PORT = 4180
const views = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 834, height: 1112 }, deviceScaleFactor: 1.5, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 }
}

const server = spawn(process.execPath, ['tests/e2e/serve.mjs', PORT, '.output-demo'], { stdio: 'inherit' })
const browser = await chromium.launch()

async function open(name, colorScheme) {
  const context = await browser.newContext({ ...views[name], colorScheme, locale: 'it-IT', reducedMotion: 'reduce' })
  const page = await context.newPage()
  // Data fissa: le immagini cambiano solo se cambia l'app
  await page.clock.setFixedTime(new Date(2026, 10, 24, 18))
  await page.goto(`http://localhost:${PORT}`)
  await page.addStyleTag({ content: 'aside[aria-label^="Demo"] { display: none !important }' })
  await page.getByRole('region', { name: 'Calendario' }).waitFor()

  return {
    page,
    async shot(file) {
      await page.mouse.move(0, 0)
      await page.waitForTimeout(700)
      await page.screenshot({ path: `docs/images/${file}.png` })
    }
  }
}

try {
  await Promise.all([
    async () => {
      const { page, shot } = await open('mobile', 'light')
      await shot('mobile-expenses')
      await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
      await page.keyboard.type('12,5')
      await page.getByRole('dialog').getByRole('button', { name: 'Ristoranti' }).click()
      await shot('mobile-add')
      await page.keyboard.press('Escape')
      await page.getByRole('link', { name: 'Riepilogo' }).click()
      await shot('mobile-overview')
    },
    async () => {
      const { page, shot } = await open('mobile', 'dark')
      await page.getByRole('button', { name: /^Ristoranti/ }).first().click()
      await shot('mobile-detail-dark')
    },
    async () => {
      const { page, shot } = await open('tablet', 'dark')
      await page.getByRole('link', { name: 'Riepilogo' }).click()
      await shot('tablet-overview-dark')
    },
    async () => {
      const { page, shot } = await open('desktop', 'light')
      await page.getByRole('button', { name: /^Ristoranti/ }).first().click()
      await shot('desktop-expenses')
    }
  ].map(run => run()))
} finally {
  await browser.close()
  server.kill()
}
