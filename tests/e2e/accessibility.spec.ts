import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'

const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

/** Problemi trovati da axe, con l'elemento che li causa. */
async function violations(page: Page): Promise<string[]> {
  if (!await page.evaluate(() => 'axe' in window))
    await page.addScriptTag({ path: axe })

  // Durante le animazioni i colori sono ancora trasparenti
  await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished.catch(() => {}))))

  return page.evaluate(async () => {
    const { violations } = await (window as unknown as { axe: typeof import('axe-core') }).axe.run()
    return violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))
  })
}

for (const colorScheme of ['light', 'dark'] as const)
  test(`nessun problema di accessibilità, tema ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })

    await page.goto('/categories')
    await page.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()
    await expect(page.getByRole('button', { name: 'Ristoranti' })).toBeVisible()
    expect(await violations(page)).toEqual([])

    await page.goto('/')
    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
    await dialog.getByRole('button', { name: 'Salva' }).click()
    await expect(dialog.getByText('Scegli una categoria')).toBeVisible()
    expect(await violations(page)).toEqual([])

    await page.keyboard.type('5')
    await dialog.getByRole('button', { name: 'Casa' }).click()
    await dialog.getByRole('button', { name: 'Salva' }).click()
    await expect(dialog).toBeHidden()
    await page.getByRole('button', { name: /^Casa/ }).click()
    await expect(page.getByRole('heading', { name: 'Dettaglio' })).toBeVisible()
    expect(await violations(page)).toEqual([])

    for (const path of ['/overview', '/settings', '/places']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await violations(page)).toEqual([])
    }
  })
