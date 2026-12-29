import { expect, test, type Page } from '@playwright/test'

/** Trascina in verticale e si ferma prima di lasciare: così conta la distanza, non la velocità. */
async function drag(page: Page, x: number, from: number, to: number) {
  const session = await page.context().newCDPSession(page)
  const touch = (type: string, y?: number) =>
    session.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: y === undefined ? [] : [{ x, y }] })
  await touch('touchStart', from)
  for (let step = 1; step <= 6; step++)
    await touch('touchMove', from + (to - from) * step / 6)
  await page.waitForTimeout(60)
  await touch('touchMove', to)
  await touch('touchEnd')
}

test('il dettaglio si trascina a tutto schermo e si chiude verso il basso, senza perdere modifiche', async ({ page }, { project }) => {
  test.skip(project.name !== 'mobile', 'Solo su mobile')
  await page.goto('/categories')
  await page.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()
  await page.getByRole('button', { name: 'Casa' }).waitFor()
  await page.getByRole('link', { name: 'Spese' }).click()
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.keyboard.type('5')
  await page.getByRole('dialog').getByRole('button', { name: 'Casa' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  const row = page.getByRole('button', { name: /^Casa/ })
  const sheet = page.getByRole('dialog', { name: 'Dettaglio' })
  const top = async () => Math.round((await sheet.boundingBox())!.y)
  await row.click()
  // Finita l'animazione, poggia sul fondo dello schermo
  await expect.poll(async () => {
    const { y, height } = (await sheet.boundingBox())!
    return Math.round(y + height)
  }).toBe(844)
  const natural = await top()
  expect(natural).toBeGreaterThan(60)

  // Poco: torna dov'era
  await drag(page, 100, natural + 30, natural + 60)
  await expect.poll(top).toBe(natural)
  // In alto, a tutto schermo; poi di nuovo alle sue dimensioni
  await drag(page, 100, natural + 30, natural - 170)
  await expect.poll(top).toBe(0)
  await drag(page, 100, 30, 230)
  await expect.poll(top).toBe(natural)

  // Con una modifica in sospeso chiede conferma e resta aperto
  await sheet.getByLabel('Nota').fill('Bozza')
  await drag(page, 100, natural + 30, natural + 230)
  await page.getByRole('button', { name: 'Continua a modificare' }).click()
  await expect.poll(top).toBe(natural)
  await expect(sheet.getByLabel('Nota')).toHaveValue('Bozza')

  await drag(page, 100, natural + 30, natural + 230)
  await page.getByRole('button', { name: 'Esci senza salvare' }).click()
  await expect(sheet).toBeHidden()
  await row.click()
  await expect(sheet.getByLabel('Nota')).toHaveValue('')
})
