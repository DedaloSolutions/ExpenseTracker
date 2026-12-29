import { expect, test, type Page } from '@playwright/test'

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-28T10:00:00')))

async function swipe(page: Page, from: number, to: number) {
  const area = (await page.getByRole('button', { name: /^martedì 15/ }).boundingBox())!
  const session = await page.context().newCDPSession(page)
  const point = (x: number) => [{ x, y: area.y + 5 }]
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) })
  for (let step = 1; step <= 5; step++)
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(from + (to - from) * step / 5) })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

test('salta a un mese lontano dall\'elenco', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'dicembre 2026' }).click()
  const dialog = page.getByRole('dialog', { name: 'Scegli il mese' })
  await dialog.getByRole('button', { name: 'Anno precedente' }).click()
  await dialog.getByRole('button', { name: 'Anno precedente' }).click()
  await dialog.getByRole('button', { name: 'marzo 2024' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'marzo 2024' })).toBeVisible()

  await page.getByRole('link', { name: 'Riepilogo' }).click()
  await page.getByText('Anno', { exact: true }).click()
  await page.getByRole('button', { name: '2026', exact: true }).click()
  await page.getByRole('dialog', { name: 'Scegli l\'anno' }).getByRole('button', { name: '2020', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: '2020', exact: true })).toBeVisible()
})

test('cambia mese scorrendo con il dito, senza selezionare un giorno', async ({ page }, { project }) => {
  test.skip(!project.use.hasTouch, 'Solo schermi touch')
  await page.goto('/')
  await swipe(page, 300, 100)
  await expect(page.getByRole('button', { name: 'gennaio 2027' })).toBeVisible()
  await expect(page.locator('[aria-pressed=true]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Mese precedente' }).click()
  await swipe(page, 170, 370)
  await expect(page.getByRole('button', { name: 'novembre 2026' })).toBeVisible()
  // Un movimento breve non basta
  await page.getByRole('button', { name: 'Mese successivo' }).click()
  await swipe(page, 200, 170)
  await expect(page.getByRole('button', { name: 'dicembre 2026' })).toBeVisible()
})
