import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test, type Page } from '@playwright/test'

const calendar = (page: Page) => page.getByRole('region', { name: 'Calendario' })
const banner = (page: Page) => page.getByText('È disponibile una nuova versione')

async function openInstalled(page: Page, url = './') {
  await page.goto(url)
  await expect(calendar(page)).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
}

test('si apre e registra spese anche senza rete', async ({ page, context }) => {
  await openInstalled(page)
  await expect(banner(page)).toBeHidden()
  await context.setOffline(true)

  // Una pagina interna mai visitata, aperta direttamente
  await page.goto('./overview')
  await expect(page.getByRole('heading', { level: 1, name: 'Riepilogo' })).toBeVisible()
  await page.goto('./categories')
  const suggested = page.getByRole('button', { name: 'Aggiungi quelle suggerite' })
  const restaurants = page.getByRole('button', { name: 'Ristoranti' })
  await expect(suggested.or(restaurants).first()).toBeVisible()

  // La demo ha già le categorie, l'app vera parte vuota
  if (!await restaurants.isVisible())
    await suggested.click()
  await expect(restaurants).toBeVisible()

  await page.goto('./')
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.keyboard.type('4321')
  await page.getByRole('dialog').getByRole('button', { name: 'Ristoranti' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.reload()
  await expect(page.getByRole('button', { name: /^Ristoranti.*4\.?321/ }).first()).toBeVisible()
})

test('il manifest e le icone sono raggiungibili', async ({ page, request }) => {
  await page.goto('./')
  const url = await page.locator('link[rel=manifest]').evaluate((link: HTMLLinkElement) => link.href)
  const { icons } = await (await request.get(url)).json()
  const touchIcon = await page.locator('link[rel=apple-touch-icon]').evaluate((link: HTMLLinkElement) => link.href)

  for (const icon of [touchIcon, ...icons.map(({ src }: { src: string }) => new URL(src, url).href)]) {
    const response = await request.get(icon)
    expect(response.headers()['content-type'], icon).toBe('image/png')
  }
})

test('la versione nuova si attiva solo quando lo chiede l\'utente', async ({ page, baseURL }) => {
  let isUpdated = false
  // Fa da tramite verso l'app e, quando serve, finge che ne sia uscita una versione nuova
  const proxy = createServer(async (request, response) => {
    try {
      const upstream = await fetch(new URL(request.url!, baseURL))
      let body = Buffer.from(await upstream.arrayBuffer())

      if (isUpdated && request.url!.endsWith('/sw.js'))
        body = Buffer.from(body.toString().replace(/VERSION = "\w+"/, 'VERSION = "nuova"'))

      response.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') ?? '' }).end(body)
    } catch {
      response.writeHead(502).end()
    }
  })
  await new Promise<void>(resolve => proxy.listen(0, resolve))

  try {
    const { port } = proxy.address() as AddressInfo
    await openInstalled(page, `http://localhost:${port}${new URL(baseURL!).pathname}`)
    // Dalla seconda apertura la pagina arriva dalla copia offline
    await page.reload()
    await expect(calendar(page)).toBeVisible()

    isUpdated = true
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update()
    })
    await expect(banner(page)).toBeVisible()
    const versions = () => page.evaluate(async () => (await caches.keys()).map(name => name.split(':').pop()))
    expect(await versions()).toHaveLength(2)

    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Aggiorna' }).click()])
    await expect(calendar(page)).toBeVisible()
    await expect(banner(page)).toBeHidden()
    expect(await versions()).toEqual(['nuova'])
  } finally {
    proxy.closeAllConnections()
    proxy.close()
  }
})
