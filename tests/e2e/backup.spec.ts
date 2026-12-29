import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const upload = (content: string | Buffer) => ({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(content) })

test('esporta un backup e lo importa in un altro browser', async ({ page, browser }, { project }) => {
  await page.goto('/categories')
  await page.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()
  await page.getByRole('button', { name: 'Ristoranti' }).waitFor()
  await page.getByRole('link', { name: 'Spese' }).click()
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.keyboard.type('12,5')
  await page.getByRole('dialog').getByRole('button', { name: 'Ristoranti' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByRole('button', { name: /^Ristoranti.*12,50/ })).toBeVisible()

  await page.getByRole('link', { name: 'Impostazioni' }).click()
  await expect(page.getByText('Nessun backup esportato finora')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Esporta' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^expensetracker-\d{4}-\d{2}-\d{2}\.json$/)
  await expect(page.getByText(/Ultimo backup esportato/)).toBeVisible()
  const content = await readFile(await file.path())

  const other = await (await browser.newContext(project.use)).newPage()
  await other.goto('/settings')
  await other.getByTestId('import-file').setInputFiles(upload(content))
  const dialog = other.getByRole('dialog')
  await expect(dialog.getByText('da aggiungere: 9.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Importa' }).click()
  await expect(dialog.getByText('aggiunti: 9.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Chiudi' }).last().click()
  await other.getByRole('link', { name: 'Spese' }).click()
  await expect(other.getByRole('button', { name: /^Ristoranti.*12,50/ })).toBeVisible()
})

test('spiega perché un file non va bene, senza modificare i dati', async ({ page }) => {
  await page.goto('/settings')
  await page.getByTestId('import-file').setInputFiles(upload('{"categories": [], "expenses": [{"id": 1}]}'))
  await expect(page.getByRole('alert').getByText('La spesa numero 1 del file non è valida.')).toBeVisible()
  await expect(page.getByRole('alert').getByText('I tuoi dati non sono stati modificati.')).toBeVisible()
})

test('nomi, note e importi lunghi non allargano la pagina', async ({ page }, { project }) => {
  const id = '00000000-0000-4000-8000-000000000001'
  const row = { created_at: 1, updated_at: 1, deleted_at: null }
  const content = JSON.stringify({
    format: 'expensetracker',
    version: 1,
    categories: [{ ...row, id, name: 'Tasse, pratiche e commissioni bancarie', color: 'red', icon: 'tag', position: 0 }],
    expenses: [{ ...row, id, date: '2026-12-28', amount_cents: 123456789, note: 'Imposta di bollo e pagamento di tutte le pratiche arretrate', category_id: id }]
  })

  await page.clock.setFixedTime(new Date('2026-12-28T10:00:00'))
  if (project.name === 'mobile')
    await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/settings')
  await page.getByTestId('import-file').setInputFiles(upload(content))
  await page.getByRole('dialog').getByRole('button', { name: 'Importa' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).last().click()

  for (const name of ['Spese', 'Riepilogo', 'Categorie']) {
    await page.getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(page.getByText('Tasse, pratiche e commissioni bancarie').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), name).toBe(0)
  }

  // Sugli schermi stretti l'ultima colonna del calendario deve restare intera
  await page.getByRole('link', { name: 'Spese' }).click()
  const sunday = (await page.getByRole('button', { name: /^domenica 27/ }).boundingBox())!
  const calendar = (await page.getByRole('region', { name: 'Calendario' }).boundingBox())!
  expect(sunday.x + sunday.width).toBeLessThanOrEqual(calendar.x + calendar.width - 16)
})
