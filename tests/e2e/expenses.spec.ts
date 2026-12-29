import { expect, test, type Page } from '@playwright/test'

async function start(page: Page) {
  await page.goto('/categories')
  await page.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()
  await expect(page.getByRole('button', { name: 'Ristoranti' })).toBeVisible()
  await page.getByRole('link', { name: 'Spese' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Spese' })).toBeVisible()
}

async function add(page: Page, keys: string, category: string) {
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  const dialog = page.getByRole('dialog')
  for (const key of keys)
    await dialog.getByRole('button', { name: key, exact: true }).click()
  await dialog.getByRole('button', { name: category }).click()
  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(dialog).toBeHidden()
}

/** Su mobile è un pannello che sale dal basso, altrove un riquadro della pagina. */
const detailOf = (page: Page) => page.getByRole('dialog', { name: 'Dettaglio' }).or(page.getByRole('region', { name: 'Dettaglio' }))

const total = (page: Page) => page.getByRole('region', { name: 'Calendario' }).locator('.amount .sr-only').first()

test('inserisce, modifica, elimina e ripristina una spesa', async ({ page }, { project }) => {
  await start(page)
  await add(page, '12,50', 'Ristoranti')
  await expect(total(page)).toHaveText(/12,50/)

  await page.getByRole('button', { name: /^Ristoranti/ }).click()
  const detail = detailOf(page)
  await detail.getByLabel('Importo').fill('20')
  await detail.getByLabel('Nota').fill('Pizza')
  await detail.getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByText('Salvato', { exact: true })).toBeVisible()

  // Su mobile salvare chiude il pannello, come nelle altre finestre
  if (project.name === 'mobile') {
    await expect(detail).toBeHidden()
    await page.getByRole('button', { name: /Pizza/ }).click()
  }
  await detail.getByRole('button', { name: 'Elimina' }).click()
  await expect(page.getByText('Nessuna spesa presente')).toBeVisible()
  await page.getByRole('listitem').filter({ hasText: 'Spesa eliminata' }).getByRole('button', { name: 'Annulla' }).click()
  await expect(page.getByRole('button', { name: /Pizza.*20,00/ })).toBeVisible()

  await page.reload()
  await expect(total(page)).toHaveText(/20,00/)
})

test('non salva senza importo e avvisa prima di perdere le modifiche', async ({ page }, { project }) => {
  const leave = () => project.name === 'mobile'
    ? detailOf(page).getByRole('button', { name: 'Chiudi' }).click()
    : page.getByRole('link', { name: 'Riepilogo' }).click()

  await start(page)
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Casa' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByRole('dialog').getByText('Inserisci l\'importo')).toBeVisible()
  await page.keyboard.press('Escape')

  await add(page, '5', 'Casa')
  await page.getByRole('button', { name: /^Casa/ }).click()
  await detailOf(page).getByLabel('Nota').fill('Bozza')
  await leave()
  await page.getByRole('button', { name: 'Continua a modificare' }).click()
  await expect(page.getByLabel('Nota')).toHaveValue('Bozza')

  await leave()
  await page.getByRole('button', { name: 'Esci senza salvare' }).click()
  if (project.name === 'mobile')
    await page.getByRole('link', { name: 'Riepilogo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Riepilogo' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Per categoria' }).getByText('5,00')).toBeVisible()
})

test('elimina una categoria senza perdere le spese', async ({ page }) => {
  await start(page)
  await add(page, '7', 'Casa')

  await page.getByRole('link', { name: 'Categorie' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Categorie' })).toBeVisible()
  await page.getByRole('button', { name: 'Casa', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina' }).click()
  await expect(page.getByText('Una spesa usa questa categoria')).toBeVisible()
  await page.getByRole('combobox', { name: 'Destinazione delle spese' }).click()
  await page.getByRole('option', { name: 'Sposta in "Altro"' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina' }).click()
  await expect(page.getByRole('button', { name: 'Casa' })).toBeHidden()

  await page.getByRole('link', { name: 'Spese' }).click()
  await expect(page.getByRole('button', { name: /^Altro.*7,00/ })).toBeVisible()
})

test('crea una categoria con colore e icona', async ({ page }) => {
  await page.goto('/categories')
  await page.getByRole('button', { name: 'Aggiungi categoria' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(dialog.getByText('Inserisci un nome')).toBeVisible()
  await dialog.getByLabel('Nome').fill('Vacanze')
  await dialog.getByRole('radio', { name: 'Celeste' }).check({ force: true })
  await dialog.getByRole('radio', { name: 'Aereo' }).check({ force: true })
  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByRole('button', { name: 'Vacanze' })).toBeVisible()
})

test('con molte categorie propone le più usate e cerca tra le altre', async ({ page }, { project }) => {
  await start(page)
  await page.getByRole('link', { name: 'Categorie' }).click()
  for (const name of ['Vacanze', 'Caffè']) {
    await page.getByRole('button', { name: 'Aggiungi categoria' }).click()
    await page.getByRole('dialog').getByLabel('Nome').fill(name)
    await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await page.getByRole('link', { name: 'Spese', exact: true }).click()

  const dialog = page.getByRole('dialog', { name: 'Aggiungi spesa' })
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.keyboard.type('3')

  // La nota cresce con il testo
  const note = dialog.getByLabel('Nota')
  const height = async () => (await note.boundingBox())!.height
  const before = await height()
  await note.fill('Una nota davvero lunga. '.repeat(12))
  await expect.poll(height).toBeGreaterThan(before * 2)

  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(dialog.getByText('Scegli una categoria')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Caffè' })).toBeHidden()
  await dialog.getByRole('button', { name: 'Altre' }).click()
  await dialog.getByLabel('Cerca una categoria').fill('caffe')
  await expect(dialog.getByRole('button', { name: 'Vacanze' })).toBeHidden()
  await dialog.getByRole('button', { name: 'Caffè' }).click()
  await expect(dialog.getByRole('button', { name: 'Caffè' })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Salva' }).click()
  await expect(dialog).toBeHidden()

  // Appena usata, ora è tra le prime; nel dettaglio è quella scelta
  await page.getByRole('button', { name: /^Caffè/ }).click()
  await expect(detailOf(page).getByRole('button', { name: 'Caffè' })).toHaveAttribute('aria-pressed', 'true')
  await detailOf(page).getByRole('button', { name: 'Altre' }).click()
  await detailOf(page).getByLabel('Cerca una categoria').fill('vac')
  await detailOf(page).getByLabel('Cerca una categoria').press('Enter')
  await expect(detailOf(page).getByRole('button', { name: 'Vacanze' })).toHaveAttribute('aria-pressed', 'true')
  await detailOf(page).getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByText('Salvato', { exact: true })).toBeVisible()
  // Su tablet il dettaglio sta al posto dell'elenco
  if (project.name === 'tablet')
    await detailOf(page).getByRole('button', { name: 'Chiudi' }).click()
  await expect(page.getByRole('button', { name: /^Vacanze.*3,00/ })).toBeVisible()
})
