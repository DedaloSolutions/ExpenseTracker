import { expect, test, type Browser, type Page } from '@playwright/test'

// Il server accetta un solo codice alla volta e i dati restano tra le prove, che quindi vanno in sequenza
test.describe.configure({ mode: 'serial' })
test.setTimeout(60_000)

const PASSWORD = 'password-di-prova'

async function login(admin: Page, password = PASSWORD) {
  await admin.goto('/server')
  await admin.getByLabel('Username').fill('admin')
  await admin.getByLabel('Password').fill(password)
  await admin.getByRole('button', { name: 'Entra' }).click()
}

const section = (page: Page, name: string) => page.getByRole('region', { name })
const status = (page: Page) => page.getByRole('navigation').getByRole('status')

async function createSpace(admin: Page, name: string) {
  await section(admin, 'Spazi').getByRole('button', { name: 'Aggiungi spazio' }).click()
  await admin.getByRole('dialog').getByLabel('Nome').fill(name)
  await admin.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(section(admin, 'Spazi').getByRole('button', { name: `Modifica ${name}` })).toBeVisible()
}

const open = async (browser: Browser) =>
  (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'it-IT' })).newPage()

/** Ogni dispositivo ha il proprio contesto, quindi il proprio database. */
async function connect(admin: Page, device: Page, name: string, spaces: string[]) {
  const pairing = section(admin, 'Collega un dispositivo')

  for (const space of ['Casa', 'Mio'])
    await pairing.getByRole('checkbox', { name: space }).setChecked(spaces.includes(space))

  await pairing.getByRole('button', { name: /codice/i }).click()
  await expect(pairing.getByRole('img', { name: /Codice QR/ })).toBeVisible()
  const code = (await pairing.getByText(/^[A-Z0-9]{10}$/).textContent())!.trim()

  await device.goto(`/settings#pair=${code}`)
  await device.getByLabel('Nome del dispositivo').fill(name)
  await device.getByRole('button', { name: 'Collega' }).click()
  await expect(device.getByRole('button', { name: 'Sincronizza ora' })).toBeVisible()
  await expect(admin.getByRole('button', { name: `Revoca ${name}` })).toBeVisible({ timeout: 10_000 })
}

async function add(page: Page, amount: string, category: string) {
  await page.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await page.keyboard.type(amount)
  await page.getByRole('dialog').getByRole('button', { name: category }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

async function chooseSpace(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Spazio aperto' }).click()
  await page.getByRole('option', { name }).click()
}

async function sync(page: Page) {
  await page.getByRole('link', { name: 'Impostazioni' }).click()
  await page.getByRole('button', { name: 'Sincronizza ora' }).click()
  await expect(status(page)).toHaveText('Sincronizzato adesso', { timeout: 10_000 })
}

test('al primo accesso la password va cambiata, e le altre sessioni si chiudono', async ({ page: admin, browser, request }) => {
  const { token } = await (await request.post('/api/admin/login', { data: { username: 'admin', password: 'admin' } })).json()
  const headers = { Authorization: `Bearer ${token}` }
  // Con la password iniziale non si può fare altro, neanche aggirando la pagina
  expect((await request.get('/api/admin/spaces', { headers })).status()).toBe(403)
  expect((await request.post('/api/admin/pairing', { headers, data: { spaces: [] } })).status()).toBe(403)

  await login(admin, 'admin')
  await expect(admin.getByText('Scegli una nuova password')).toBeVisible()
  await admin.getByLabel('Password attuale').fill('admin')
  await admin.getByLabel('Nuova password', { exact: true }).fill('corta')
  await admin.getByRole('button', { name: 'Salva' }).click()
  await expect(admin.getByText('Servono almeno 10 caratteri')).toBeVisible()
  await admin.getByLabel('Nuova password', { exact: true }).fill(PASSWORD)
  await admin.getByLabel('Ripeti la nuova password').fill(PASSWORD)
  await admin.getByRole('button', { name: 'Salva' }).click()
  await expect(admin.getByText('Nessuno spazio', { exact: true })).toBeVisible()
  expect((await request.get('/api/admin/spaces', { headers })).status()).toBe(401)

  await createSpace(admin, 'Casa')
  await createSpace(admin, 'Mio')

  const other = await open(browser)
  await login(other, 'admin')
  await expect(other.getByRole('alert')).toHaveText('Username o password sbagliati')
})

test('due dispositivi collegati con il QR condividono le spese, anche dopo essere stati offline', async ({ browser, page: admin }) => {
  await login(admin)
  const [phone, computer] = [await open(browser), await open(browser)]
  await connect(admin, phone, 'Telefono', ['Casa'])
  await connect(admin, computer, 'Computer', ['Casa'])
  // Un solo spazio: l'app non ne parla
  await phone.getByRole('link', { name: 'Categorie' }).click()
  await expect(phone.getByRole('combobox', { name: 'Spazio aperto' })).toBeHidden()

  await phone.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()
  await expect(phone.getByRole('button', { name: 'Ristoranti' })).toBeVisible()

  await phone.context().setOffline(true)
  await add(phone, '33,5', 'Ristoranti')
  await expect(status(phone)).toHaveText(/in attesa/)

  // Al ritorno della rete la sincronizzazione riparte da sola
  await phone.context().setOffline(false)
  await expect(status(phone)).toHaveText('Sincronizzato adesso', { timeout: 10_000 })

  await sync(computer)
  await computer.getByRole('link', { name: 'Spese' }).click()
  await expect(computer.getByRole('button', { name: /^Ristoranti.*33,50/ })).toBeVisible()

  // Un dispositivo revocato non può più sincronizzarsi, ma conserva i suoi dati
  await admin.getByRole('button', { name: 'Revoca Computer' }).click()
  await expect(admin.getByRole('button', { name: 'Revoca Computer' })).toBeHidden()
  await computer.reload()
  await expect(status(computer)).toHaveText(/non autorizzato/)
  await expect(computer.getByRole('button', { name: /^Ristoranti.*33,50/ })).toBeVisible()
})

test('un telefono già in uso sceglie dove unire le spese, poi le sposta tra gli spazi', async ({ browser, page: admin }) => {
  const phone = await open(browser)
  await phone.goto('/categories')
  await phone.getByRole('button', { name: 'Aggiungi quelle suggerite' }).click()
  await phone.getByRole('button', { name: 'Ristoranti' }).waitFor()
  await add(phone, '12', 'Ristoranti')

  await login(admin)
  await connect(admin, phone, 'Già usato', ['Casa', 'Mio'])
  const dialog = phone.getByRole('dialog', { name: /Dove metto le spese/ })
  await expect(dialog.getByText('Una spesa passerà nello spazio scelto.')).toBeVisible()
  await dialog.getByRole('combobox').click()
  await phone.getByRole('option', { name: 'Mio' }).click()
  await dialog.getByRole('button', { name: 'Unisci a uno spazio' }).click()
  await expect(phone.getByText('Spese unite', { exact: true })).toBeVisible()

  await phone.getByRole('link', { name: 'Spese' }).click()
  await chooseSpace(phone, 'Casa')
  // Le categorie suggerite di "Casa" e quelle del telefono hanno ID diversi: non si mescolano
  await expect(phone.getByRole('button', { name: /^Ristoranti.*33,50/ })).toBeVisible()
  await expect(phone.getByRole('button', { name: /12,00/ })).toBeHidden()

  // Nell'inserimento rapido lo spazio si può cambiare prima di salvare
  await phone.getByRole('button', { name: 'Aggiungi spesa' }).click()
  await phone.keyboard.type('5')
  await phone.getByRole('dialog').getByRole('combobox', { name: 'Spazio' }).click()
  await phone.getByRole('option', { name: 'Mio' }).click()
  await phone.getByRole('dialog').getByRole('button', { name: 'Salute' }).click()
  await phone.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await expect(phone.getByRole('dialog')).toBeHidden()
  await chooseSpace(phone, 'Mio')
  await expect(phone.getByRole('button', { name: /^Salute.*5,00/ })).toBeVisible()

  await phone.getByRole('button', { name: /^Ristoranti.*12,00/ }).click()
  await phone.getByRole('button', { name: 'Sposta in un altro spazio' }).click()
  await expect(phone.getByRole('dialog').getByText('La spesa sparirà da "Mio" e comparirà in "Casa".')).toBeVisible()
  await phone.getByRole('dialog').getByRole('button', { name: 'Sposta la spesa' }).click()
  await expect(phone.getByRole('button', { name: /^Ristoranti/ })).toBeHidden()
  await chooseSpace(phone, 'Casa')
  await expect(phone.getByRole('button', { name: /^Ristoranti.*12,00/ })).toBeVisible()
  await sync(phone)

  // Togliendo l'accesso la copia locale sparisce
  await admin.getByRole('group', { name: 'Spazi di Già usato' }).getByRole('checkbox', { name: 'Mio' }).click()
  await expect(admin.getByRole('group', { name: 'Spazi di Già usato' }).getByRole('checkbox', { name: 'Mio' })).not.toBeChecked()
  await sync(phone)
  await phone.getByRole('link', { name: 'Spese' }).click()
  await expect(phone.getByRole('combobox', { name: 'Spazio aperto' })).toBeHidden()
  await expect(phone.getByRole('button', { name: /^Ristoranti.*12,00/ })).toBeVisible()

  // Con una modifica mai inviata, invece, prima si chiede
  await phone.context().setOffline(true)
  await add(phone, '77', 'Casa')
  await admin.getByRole('group', { name: 'Spazi di Già usato' }).getByRole('checkbox', { name: 'Casa' }).click()
  await expect(admin.getByRole('group', { name: 'Spazi di Già usato' }).getByRole('checkbox', { name: 'Casa' })).not.toBeChecked()
  await phone.context().setOffline(false)
  await expect(phone.getByText('"Casa" non è più disponibile sul server')).toBeVisible({ timeout: 10_000 })
  await expect(phone.getByRole('button', { name: /77,00/ })).toBeVisible()
  await phone.getByRole('button', { name: 'Elimina la copia' }).click()
  await phone.getByRole('dialog').getByRole('button', { name: 'Elimina' }).click()
  await expect(phone.getByText('Nessuna spesa presente')).toBeVisible()
})

test('il file della vecchia app, importato in uno spazio, arriva solo a chi vi accede', async ({ browser, page: admin }) => {
  await login(admin)
  const phone = await open(browser)
  await connect(admin, phone, 'Telefono nuovo', ['Mio'])
  const dump = {
    categories: [{ id: 1, name: 'Ferramenta' }],
    expenses: [{ id: 1, date: '2025-06-30T22:00:00.000Z', price: 1234.5, notes: 'Trapano', categoryId: 1 }]
  }

  await admin.getByTestId('import-file').setInputFiles({ name: 'dump.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(dump)) })
  const dialog = admin.getByRole('dialog')
  await expect(dialog.getByRole('definition').filter({ hasText: '1.234,50' })).toBeVisible()
  await dialog.getByRole('combobox', { name: 'Importa in' }).click()
  await admin.getByRole('option', { name: 'Mio', exact: true }).click()
  await expect(dialog.getByRole('combobox', { name: 'Importa in' })).toHaveText('Mio')
  await dialog.getByText('Totali per mese').click()
  await expect(dialog.getByRole('row', { name: /luglio 2025/i })).toBeVisible()
  await dialog.getByRole('button', { name: 'Importa' }).click()
  await expect(dialog.getByText('Import completato')).toBeVisible()
  await dialog.getByRole('button', { name: 'Chiudi' }).last().click()

  await sync(phone)
  await phone.getByRole('link', { name: 'Categorie' }).click()
  await expect(phone.getByRole('button', { name: 'Ferramenta' })).toBeVisible()

  // Lo spazio si elimina solo riscrivendone il nome
  await section(admin, 'Spazi').getByRole('button', { name: 'Modifica Mio' }).click()
  await dialog.getByRole('button', { name: 'Elimina' }).click()
  await expect(dialog.getByRole('button', { name: 'Elimina spazio' })).toBeDisabled()
  await dialog.getByLabel('Per confermare scrivi: Mio').fill('Mio')
  await dialog.getByRole('button', { name: 'Elimina spazio' }).click()
  await expect(section(admin, 'Spazi').getByRole('button', { name: 'Modifica Mio' })).toBeHidden()
  await sync(phone)
  await phone.getByRole('link', { name: 'Categorie' }).click()
  await expect(phone.getByRole('button', { name: 'Ferramenta' })).toBeHidden()
})

test('le API rifiutano chi non è autorizzato', async ({ request }) => {
  const space = '00000000-0000-4000-8000-000000000001'
  expect((await request.get('/api/sync/spaces')).status()).toBe(401)
  expect((await request.get(`/api/sync/pull?space=${space}&cursor=0`)).status()).toBe(401)
  expect((await request.post('/api/sync/push', { data: { space, changes: [], cursor: 0 } })).status()).toBe(401)

  for (const path of ['devices', 'spaces', `spaces/${space}/export`])
    expect((await request.get(`/api/admin/${path}`)).status(), path).toBe(401)

  expect((await request.post('/api/admin/spaces', { data: { name: 'x', color: 'red', icon: 'house' } })).status()).toBe(401)
  expect((await request.put(`/api/admin/spaces/${space}`, { data: {} })).status()).toBe(401)
  expect((await request.delete(`/api/admin/spaces/${space}`, { data: {} })).status()).toBe(401)
  expect((await request.put(`/api/admin/devices/${space}`, { data: { spaces: [] } })).status()).toBe(401)
  expect((await request.delete(`/api/admin/devices/${space}`)).status()).toBe(401)
  expect((await request.put('/api/admin/credentials', { data: {} })).status()).toBe(401)
  expect((await request.post('/api/admin/pairing', { data: { spaces: [space] } })).status()).toBe(401)
  expect((await request.post('/api/admin/import', { data: { content: '{}', dryRun: true } })).status()).toBe(401)
  expect((await request.post('/api/admin/login', { data: { username: 'admin', password: 'sbagliata' } })).status()).toBe(401)
  expect((await request.post('/api/pair', { data: { code: 'SBAGLIATO', name: 'x' } })).status()).toBe(401)
})

test('solo le API di sincronizzazione accettano richieste da altri siti', async ({ request }) => {
  const preflight = (path: string) => request.fetch(path, {
    method: 'OPTIONS',
    headers: { 'Origin': 'https://localhost', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization' }
  })

  const allowed = await preflight('/api/sync/push')
  expect(allowed.status()).toBe(204)
  expect(allowed.headers()['access-control-allow-headers']).toMatch(/authorization/i)
  expect((await preflight('/api/admin/login')).headers()['access-control-allow-origin']).toBeUndefined()
})
