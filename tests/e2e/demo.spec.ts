import { expect, test } from '@playwright/test'

test('la demo parte piena, conserva le modifiche e si ripristina', async ({ page }) => {
  const failed: string[] = []
  page.on('response', response => response.status() >= 400 && failed.push(response.url()))

  await page.goto('./')
  const total = page.getByRole('region', { name: 'Calendario' }).locator('.amount .sr-only').first()
  await expect(total).toBeVisible()
  const initial = await total.textContent()

  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.keyboard.type('1000')
  await page.getByRole('dialog').getByRole('button', { name: 'Ristoranti' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(total).not.toHaveText(initial!)
  const changed = await total.textContent()
  await page.reload()
  await expect(total).toHaveText(changed!)

  await page.getByRole('link', { name: 'Impostazioni' }).click()
  await expect(page.getByRole('region', { name: 'Backup' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Server e sincronizzazione' })).toBeHidden()

  await page.getByRole('button', { name: 'Ripristina' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Spese' })).toBeVisible()
  await expect(total).toHaveText(initial!)
  expect(failed).toEqual([])
})
