import { expect, test } from '@playwright/test'

test('riconosce un luogo dalla posizione, poi lo rinomina ed elimina', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 45.4642, longitude: 9.19, accuracy: 15 })

  await page.goto('/categories')
  await page.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()
  await page.getByRole('button', { name: 'Ristoranti' }).waitFor()
  await page.getByRole('link', { name: 'Impostazioni' }).click()
  await page.getByRole('switch', { name: 'Riconosci i luoghi' }).click()
  await expect(page.getByRole('switch', { name: 'Riconosci i luoghi' })).toBeChecked()

  await page.getByRole('link', { name: 'Spese' }).click()
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.keyboard.type('8')
  await page.getByRole('dialog').getByRole('button', { name: 'Ristoranti' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()

  await page.getByRole('link', { name: 'Impostazioni' }).click()
  await page.getByRole('link', { name: 'Gestisci i luoghi' }).click()
  await expect(page.getByRole('region', { name: 'Luogo senza nome' }).getByText('8,00')).toBeVisible()

  await page.getByLabel('Nome del luogo').fill('Pizzeria')
  await page.getByLabel('Nome del luogo').press('Enter')
  await expect(page.getByRole('region', { name: 'Pizzeria' })).toBeVisible()

  await page.getByRole('button', { name: 'Elimina tutti i luoghi' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina' }).click()
  await expect(page.getByText('Nessun luogo riconosciuto')).toBeVisible()
})

test('spiega il permesso prima di chiederlo, e senza resta tutto spento', async ({ page }) => {
  await page.goto('/settings')
  const toggle = page.getByRole('switch', { name: 'Riconosci i luoghi' })
  await toggle.click()
  await expect(page.getByRole('dialog', { name: 'Usare la tua posizione?' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Non ora' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(toggle).not.toBeChecked()
})
