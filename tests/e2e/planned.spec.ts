import { expect, test } from '@playwright/test'

test('una spesa prevista si aggiunge, si paga e si annulla, senza contare prima nei totali', async ({ page }) => {
  await page.goto('/overview')
  const panel = page.getByRole('region', { name: 'In arrivo' })
  await panel.getByRole('button', { name: 'Aggiungi' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()

  // Scadenza già passata: va confermata
  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(dialog.getByText('Scegli una categoria')).toBeVisible()
  await dialog.getByLabel('Nome').fill('Assicurazione auto')
  await dialog.getByLabel('Importo stimato').fill('480')
  await dialog.getByLabel('Scadenza').fill('2025-01-31')
  await dialog.getByRole('button', { name: 'Trasporti' }).click()
  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(dialog).toBeHidden()
  await expect(panel.getByText('Da confermare: 31 gen 2025')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Per categoria' }).getByText('Trasporti')).toBeHidden()

  // Il promemoria nella pagina delle spese porta al riquadro
  await page.getByRole('link', { name: 'Spese', exact: true }).click()
  await page.getByRole('link', { name: 'Da confermare: Assicurazione auto' }).click()
  await panel.getByRole('button', { name: 'Segna Assicurazione auto come pagata' }).click()
  await expect(dialog.getByText('Prossima scadenza: 31 gen 2026')).toBeVisible()
  await dialog.getByLabel('Importo pagato').fill('510,50')
  await dialog.getByRole('button', { name: 'Pagata' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('region', { name: 'Per categoria' }).getByText('510,50')).toBeVisible()
  await expect(panel.getByText('31 gen 2026')).toBeVisible()

  await page.getByRole('listitem').filter({ hasText: '510,50 € aggiunti' }).getByRole('button', { name: 'Annulla' }).click()
  await expect(panel.getByText('Da confermare: 31 gen 2025')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Per categoria' }).getByText('Trasporti')).toBeHidden()

  // Spostandola tra quattro mesi compare la quota, in alto e nel riquadro
  await panel.getByRole('button', { name: /^Assicurazione auto/ }).click()
  const now = new Date()
  const due = new Date(now.getFullYear(), now.getMonth() + 4, 10)
  await dialog.getByLabel('Scadenza').fill(`${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-10`)
  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(panel.getByText('120 € al mese')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Totale' }).getByText('Questo mese metti da parte 120 €')).toBeVisible()

  await panel.getByRole('button', { name: /^Assicurazione auto/ }).click()
  await dialog.getByRole('button', { name: 'Elimina' }).click()
  await expect(panel.getByText('Nessuna spesa prevista')).toBeVisible()
})
