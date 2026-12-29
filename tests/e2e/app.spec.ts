import { expect, test } from '@playwright/test'

const pages = [
  { path: '/', name: 'Spese' },
  { path: '/overview', name: 'Riepilogo' },
  { path: '/categories', name: 'Categorie' },
  { path: '/settings', name: 'Impostazioni' }
]

test('naviga tra le pagine senza errori, scorrimento laterale o servizi esterni', async ({ page, baseURL }) => {
  const problems: string[] = []
  page.on('console', message => message.type() === 'error' && problems.push(message.text()))
  page.on('pageerror', error => problems.push(error.message))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!))
      problems.push(`Richiesta esterna: ${request.url()}`)
  })

  await page.goto('/')

  for (const { name } of pages) {
    await page.getByRole('navigation').getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  }

  expect(problems).toEqual([])
})

test('adatta menu e riquadri allo schermo', async ({ page }, { project }) => {
  await page.goto('/')
  const menu = (await page.getByRole('navigation').boundingBox())!
  const main = (await page.getByRole('region', { name: 'Calendario' }).boundingBox())!
  const list = (await page.getByRole('region', { name: 'Spese del mese' }).boundingBox())!
  const detail = page.getByRole('region', { name: 'Dettaglio' })

  if (project.name === 'mobile') {
    expect(menu.y + menu.height).toBe(844)
    expect(list.y).toBeGreaterThan(main.y)
    await expect(detail).toBeHidden()
  } else {
    expect(menu.x).toBe(0)
    expect(menu.width).toBe(project.name === 'tablet' ? 96 : 240)
    expect(list.x).toBeGreaterThan(main.x)
    await expect(detail).toBeVisible({ visible: project.name === 'desktop' })
  }
})

test('su mobile il pulsante + sta solo nella pagina iniziale', async ({ page }, { project }) => {
  test.skip(project.name !== 'mobile', 'Altrove è nel menu laterale')
  const button = page.getByRole('button', { name: 'Aggiungi spesa' })

  for (const { path } of pages) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(button).toBeVisible({ visible: path === '/' })
  }
})

test('conserva le preferenze dopo il ricaricamento', async ({ page }) => {
  await page.goto('/settings')
  await page.getByText('Scuro', { exact: true }).click()
  await page.getByRole('radio', { name: 'Rosa' }).check({ force: true })
  await page.getByText('English').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB')
  await expect(page.getByRole('radio', { name: 'Rose' })).toBeChecked()

  // Il colore scelto è applicato davvero, non solo selezionato
  const [primary, rose] = await page.locator('html').evaluate((html) => {
    const style = getComputedStyle(html)
    return [style.getPropertyValue('--ui-primary'), style.getPropertyValue('--color-rose-400')]
  })
  expect(rose).toBeTruthy()
  expect(primary).toBe(rose)
})

test('due schede aperte insieme non perdono dati', async ({ context }) => {
  const [first, second] = await Promise.all([context.newPage(), context.newPage()])
  await Promise.all([first.goto('/settings'), second.goto('/settings')])

  await first.getByRole('radio', { name: 'Viola' }).check({ force: true })
  await second.getByText('English').click()
  await expect(second.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()

  await first.reload()
  await expect(first.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(first.getByRole('radio', { name: 'Violet' })).toBeChecked()
})

test('mostra una pagina di errore per gli indirizzi inesistenti', async ({ page }) => {
  await page.goto('/non-esiste')
  await expect(page.getByText('Pagina non trovata')).toBeVisible()
  await page.getByRole('button', { name: 'Torna alle spese' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Spese' })).toBeVisible()
})
