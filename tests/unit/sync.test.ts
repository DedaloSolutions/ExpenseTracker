import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import initSqlJs from 'sql.js'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRepositories } from '~/database'
import { createDatabase } from '~/database/database'
import { openSqlJs } from '~/database/drivers/sqljs'
import { migrate } from '~/database/migrations'
import { createClock } from '~/sync/clock'
import { countPending, detachSpaces, synchronize, type SyncTransport } from '~/sync/engine'
import { SyncError } from '~/sync/errors'
import { LEGACY_SPACE_ID } from '#shared/utils/schema'
import { monthRange } from '#shared/utils/date'
import { SYNC_PROTOCOL, parseChange, type RemoteSpace } from '#shared/utils/sync'
import { createServerStore, type ServerStore } from '../../server/utils/store'

const sql = await initSqlJs()
const march = monthRange(2025, 3)

// Tempo simulato: avanza di un secondo a ogni lettura
let time: number
let server: ServerStore
let serverDatabase: DatabaseSync
let home: RemoteSpace

const tick = () => (time += 1000)

beforeEach(() => {
  time = Date.UTC(2025, 2, 1)
  serverDatabase = new DatabaseSync(':memory:')
  server = createServerStore(serverDatabase, tick)
  home = server.createSpace({ name: 'Casa', color: 'blue', icon: 'house' })
})

/** @param access Spazi concessi al dispositivo, `home` se assente */
async function device(clockError = 0, access: RemoteSpace[] = [home]) {
  const clock = createClock(() => tick() + clockError)
  const database = createDatabase(await openSqlJs(sql), { now: clock.now })
  await migrate(database)
  const { deviceId } = server.pair(server.createPairingCode(access.map(({ id }) => id)).code, 'Prova')!

  const check = (spaceId: string) => {
    if (!server.canAccess(deviceId, spaceId))
      throw new SyncError('forbidden')
  }

  const transport: SyncTransport = {
    time: async () => ({ now: tick(), protocol: SYNC_PROTOCOL }),
    spaces: async () => server.deviceSpaces(deviceId),
    // Il passaggio da JSON riproduce ciò che viaggia davvero in rete
    push: async (spaceId, changes, cursor) => {
      check(spaceId)
      return server.push(spaceId, JSON.parse(JSON.stringify(changes)).map(parseChange), cursor)
    },
    pull: async (spaceId, cursor) => {
      check(spaceId)
      return JSON.parse(JSON.stringify(server.pull(spaceId, cursor, 3)))
    }
  }

  const target = {
    ...createRepositories(database),
    id: deviceId,
    database,
    transport,
    sync: () => synchronize(database, transport, clock),
    pending: () => countPending(database)
  }
  await target.sync()
  return target
}

/** Copia del server in questo momento: la funzione restituita lo riporta qui. */
function backupServer() {
  const path = join(mkdtempSync(join(tmpdir(), 'expensetracker-')), 'backup.sqlite')
  serverDatabase.exec(`VACUUM INTO '${path}'`)
  return () => server = createServerStore(new DatabaseSync(path), tick)
}

type TestDevice = Awaited<ReturnType<typeof device>>

const category = (target: TestDevice, name = 'Spesa', space = home) => target.categories.create(space.id, { name, color: 'teal', icon: 'tag' })
const amounts = async (target: TestDevice, space = home) => (await target.expenses.list({ spaceId: space.id, ...march })).map(({ amountCents }) => amountCents).sort((a, b) => a - b)

/** Due dispositivi che condividono già una categoria e una spesa. */
async function pair(secondClockError = 0) {
  const [phone, computer] = [await device(), await device(secondClockError)]
  const { id: categoryId } = await category(phone)
  const { id } = await phone.expenses.create({ date: '2025-03-04', amountCents: 100, categoryId })
  await phone.sync()
  await computer.sync()
  return { phone, computer, categoryId, id }
}

describe('due dispositivi', () => {
  it('uniscono ciò che hanno aggiunto offline', async () => {
    const { phone, computer, categoryId } = await pair()

    // Più record della dimensione di una pagina
    for (const amountCents of [1, 2, 3, 4, 5])
      await phone.expenses.create({ date: '2025-03-05', amountCents, categoryId })
    await computer.expenses.create({ date: '2025-03-06', amountCents: 6, categoryId })
    expect(await phone.pending()).toBe(5)

    await phone.sync()
    await computer.sync()
    await phone.sync()

    expect(await amounts(phone)).toEqual([1, 2, 3, 4, 5, 6, 100])
    expect(await phone.expenses.list({ spaceId: home.id, ...march })).toEqual(await computer.expenses.list({ spaceId: home.id, ...march }))
    expect(await phone.pending() + await computer.pending()).toBe(0)
  })

  it.each(['phone', 'computer'])('in caso di conflitto vince la modifica più recente, anche se si sincronizza prima %s', async (order) => {
    const { phone, computer, id } = await pair()
    await phone.expenses.update(id, { amountCents: 200 })
    await computer.expenses.update(id, { amountCents: 300 })

    const [first, second] = order === 'phone' ? [phone, computer] : [computer, phone]
    await first.sync()
    await second.sync()
    await first.sync()

    expect(await amounts(phone)).toEqual([300])
    expect(await amounts(computer)).toEqual([300])
  })

  it('propagano eliminazioni e ripristini', async () => {
    const { phone, computer, id } = await pair()

    await phone.expenses.remove(id)
    await phone.sync()
    await computer.sync()
    expect(await amounts(computer)).toEqual([])

    await computer.expenses.restore(id)
    await computer.sync()
    await phone.sync()
    expect(await amounts(phone)).toEqual([100])
  })

  it('ricevono una categoria modificata dopo le spese che la usano', async () => {
    const { phone, categoryId } = await pair()
    for (let index = 0; index < 5; index++)
      await phone.expenses.create({ date: '2025-03-05', amountCents: 1, categoryId })
    await phone.sync()
    await phone.categories.update(categoryId, { name: 'Alimentari' })
    await phone.sync()

    const tablet = await device()
    await tablet.sync()
    expect((await tablet.categories.list())[0]!.name).toBe('Alimentari')
    expect(await amounts(tablet)).toHaveLength(6)
  })

  it('non duplicano le categorie suggerite', async () => {
    const suggestions = [{ id: '5f0c1c1e-0001-4000-8000-000000000001', name: 'Spesa', color: 'teal', icon: 'tag' }]
    const [phone, computer] = [await device(), await device()]
    await phone.categories.addSuggested(home.id, suggestions)
    await computer.categories.addSuggested(home.id, suggestions)
    await phone.sync()
    await computer.sync()
    await phone.sync()

    expect(await phone.categories.list()).toHaveLength(1)
    expect(await phone.categories.list()).toEqual(await computer.categories.list())
  })
})

describe('orologi sbagliati', () => {
  const year = 365 * 86_400_000

  it('un dispositivo avanti di un anno non vince sempre', async () => {
    const { phone, computer, id } = await pair(year)
    await computer.expenses.update(id, { amountCents: 300 })
    await phone.expenses.update(id, { amountCents: 200 })
    await computer.sync()
    await phone.sync()
    await computer.sync()

    expect(await amounts(phone)).toEqual([200])
    expect(await amounts(computer)).toEqual([200])
  })

  it('un dispositivo indietro di un anno non perde le modifiche', async () => {
    const { phone, computer, id } = await pair(-year)
    await phone.expenses.update(id, { amountCents: 200 })
    await phone.sync()
    await computer.expenses.update(id, { amountCents: 300 })
    await computer.sync()
    await phone.sync()

    expect(await amounts(phone)).toEqual([300])
  })

  it('corregge le modifiche fatte prima della prima sincronizzazione', async () => {
    const { phone } = await pair()
    const wrong = await device(year)
    await category(wrong, 'Casa')
    await wrong.sync()
    await phone.sync()

    const received = (await phone.categories.list()).find(({ name }) => name === 'Casa')!
    expect(Math.abs(received.updatedAt - time)).toBeLessThan(120_000)
  })
})

describe('interruzioni', () => {
  it('rinviare le stesse modifiche non crea doppioni', async () => {
    const { phone, computer, categoryId } = await pair()
    await phone.expenses.create({ date: '2025-03-05', amountCents: 5, categoryId })

    // Il server salva, ma la risposta si perde
    const push = phone.transport.push
    phone.transport.push = async (spaceId, changes, cursor) => {
      await push(spaceId, changes, cursor)
      throw new Error('rete')
    }
    await expect(phone.sync()).rejects.toThrow('rete')
    expect(await phone.pending()).toBe(1)

    phone.transport.push = push
    await phone.sync()
    await computer.sync()
    expect(await amounts(computer)).toEqual([5, 100])
  })

  it('se si interrompe la ricezione non salva dati parziali', async () => {
    const { phone, computer, categoryId } = await pair()
    for (let index = 0; index < 7; index++)
      await phone.expenses.create({ date: '2025-03-05', amountCents: 1, categoryId })
    await phone.sync()

    const pull = computer.transport.pull
    let calls = 0
    computer.transport.pull = async (spaceId, cursor) => {
      if (++calls === 2)
        throw new Error('rete')
      return pull(spaceId, cursor)
    }
    await expect(computer.sync()).rejects.toThrow('rete')
    expect(await amounts(computer)).toEqual([100])

    await computer.sync()
    expect(await amounts(computer)).toHaveLength(8)
  })

  it('una modifica fatta durante l\'invio resta in attesa', async () => {
    const { phone, computer, id } = await pair()
    await phone.expenses.update(id, { amountCents: 200 })

    const push = phone.transport.push
    phone.transport.push = async (spaceId, changes, cursor) => {
      const response = await push(spaceId, changes, cursor)
      await phone.expenses.update(id, { amountCents: 250 })
      return response
    }
    await phone.sync()
    expect(await phone.pending()).toBe(1)
    expect(await amounts(phone)).toEqual([250])

    phone.transport.push = push
    await phone.sync()
    await computer.sync()
    expect(await amounts(computer)).toEqual([250])
  })

  it('se il server torna a un vecchio backup i dispositivi lo ripopolano', async () => {
    const [phone, computer] = [await device(), await device()]
    const restore = backupServer()
    const { id: categoryId } = await category(phone)
    await phone.expenses.create({ date: '2025-03-04', amountCents: 100, categoryId })
    await phone.sync()
    await computer.sync()

    restore()
    await phone.expenses.create({ date: '2025-03-05', amountCents: 5, categoryId })
    await phone.sync()
    await computer.sync()

    const tablet = await device()
    expect(await amounts(tablet)).toEqual([5, 100])
  })

  it('uno spazio che il backup del server non conosce ancora non viene cancellato', async () => {
    const phone = await device()
    const restore = backupServer()
    const holiday = server.createSpace({ name: 'Vacanza', color: 'sky', icon: 'plane' })
    server.setAccess(phone.id, [home.id, holiday.id])
    await phone.sync()
    const { id: categoryId } = await category(phone, 'Hotel', holiday)
    await phone.expenses.create({ date: '2025-03-05', amountCents: 5, categoryId })
    await phone.sync()

    restore()
    await phone.sync()
    expect(await amounts(phone, holiday)).toEqual([5])
    expect(await phone.spaces.list()).toMatchObject([{ name: 'Casa', isRevoked: false }, { name: 'Vacanza', isRevoked: true }])
  })
})

describe('spazi', () => {
  const create = (target: TestDevice, categoryId: string, amountCents: number) => target.expenses.create({ date: '2025-03-05', amountCents, categoryId })

  /** Il telefono vede entrambi gli spazi, il computer solo la casa. */
  async function household() {
    const mine = server.createSpace({ name: 'Mio', color: 'teal', icon: 'user' })
    const phone = await device(0, [home, mine])
    const computer = await device()
    const shared = await category(phone, 'Spesa', home)
    const personal = await category(phone, 'Regali', mine)
    const expense = await create(phone, shared.id, 100)
    await create(phone, personal.id, 7)
    await phone.sync()
    await computer.sync()
    return { phone, computer, mine, shared, personal, expense }
  }

  it('un dispositivo riceve solo i dati dei propri spazi', async () => {
    const { phone, computer, mine } = await household()
    expect((await phone.spaces.list()).map(({ name }) => name)).toEqual(['Casa', 'Mio'])
    expect((await computer.spaces.list()).map(({ name }) => name)).toEqual(['Casa'])
    expect(await amounts(computer)).toEqual([100])
    expect(await computer.database.query('SELECT * FROM expenses WHERE space_id <> ?', [home.id])).toEqual([])
    await expect(computer.transport.pull(mine.id, 0)).rejects.toMatchObject({ kind: 'forbidden' })
  })

  it('conoscere un ID non basta per leggere o modificare un record di un altro spazio', async () => {
    const { mine, personal, expense } = await household()
    const [stolen] = server.pull(mine.id, 0).changes.filter(({ id }) => id === personal.id)
    const [own] = server.pull(home.id, 0).changes.filter(({ id }) => id === expense.id)

    expect(() => server.push(home.id, [{ ...stolen!, updatedAt: time * 2 }])).toThrow('another space')
    expect(() => server.push(home.id, [{ ...own!, updatedAt: time * 2, values: { ...own!.values, category_id: personal.id } }])).toThrow('another space')
    expect(server.pull(mine.id, 0).changes.find(({ id }) => id === personal.id)).toEqual(stolen)
  })

  it('un nuovo accesso scarica tutto lo storico, e toglierlo cancella la copia locale', async () => {
    const { computer, mine } = await household()
    server.setAccess(computer.id, [home.id, mine.id])
    await computer.sync()
    expect(await amounts(computer, mine)).toEqual([7])

    server.setAccess(computer.id, [home.id])
    await computer.sync()
    expect(await computer.database.query('SELECT * FROM expenses WHERE space_id = ?', [mine.id])).toEqual([])
    expect(await amounts(computer)).toEqual([100])

    server.setAccess(computer.id, [home.id, mine.id])
    await computer.sync()
    expect(await amounts(computer, mine)).toEqual([7])
  })

  it('se si toglie l\'accesso con modifiche mai inviate la copia resta, e ridandolo partono', async () => {
    const { phone, computer, shared } = await household()
    await create(computer, shared.id, 55)
    server.setAccess(computer.id, [])
    await computer.sync()

    expect(await computer.spaces.list()).toMatchObject([{ id: home.id, isRevoked: true }])
    expect(await amounts(computer)).toEqual([55, 100])
    expect(await computer.pending()).toBe(0)

    server.setAccess(computer.id, [home.id])
    await computer.sync()
    await phone.sync()
    expect(await computer.spaces.list()).toMatchObject([{ isRevoked: false }])
    expect(await amounts(phone)).toEqual([55, 100])

    // Rinunciandoci resta comunque uno spazio in cui lavorare
    await create(computer, shared.id, 66)
    server.setAccess(computer.id, [])
    await computer.sync()
    await computer.spaces.discard(home.id)
    expect(await computer.spaces.list()).toMatchObject([{ name: '', isRemote: false }])
  })

  it('eliminare uno spazio dal server lo toglie dai dispositivi', async () => {
    const { phone, mine } = await household()
    server.deleteSpace(mine.id)
    await phone.sync()
    expect((await phone.spaces.list()).map(({ name }) => name)).toEqual(['Casa'])
    expect(server.pull(home.id, 0).changes).toHaveLength(2)
  })

  it.each([true, false])('spostare una spesa mentre un altro dispositivo la modifica offline non la duplica (sposta per primo: %s)', async (isMoveFirst) => {
    const { phone, computer, mine, personal, expense } = await household()
    const moved = await phone.expenses.move(expense.id, personal.id)
    // Più recente dello spostamento, eppure non deve farla ricomparire
    await computer.expenses.update(expense.id, { amountCents: 150 })

    for (const target of isMoveFirst ? [phone, computer, phone] : [computer, phone, computer, phone])
      await target.sync()

    expect(moved.spaceId).toBe(mine.id)
    expect(await amounts(phone)).toEqual([])
    expect(await amounts(computer)).toEqual([])
    expect(await amounts(phone, mine)).toEqual([7, 100])
    expect(JSON.stringify(server.pull(home.id, 0))).not.toContain(moved.id)
    expect(await phone.pending() + await computer.pending()).toBe(0)

    await phone.expenses.revertMove(expense.id, moved.id)
    await phone.sync()
    await computer.sync()
    expect(await amounts(computer)).toEqual([100])
    expect(await amounts(phone, mine)).toEqual([7])
  })

  it('due dispositivi che spostano la stessa spesa offline non la duplicano', async () => {
    const { phone, computer, mine, personal, expense } = await household()
    server.setAccess(computer.id, [home.id, mine.id])
    await computer.sync()
    for (const target of [phone, computer])
      await target.expenses.move(expense.id, personal.id)
    for (const target of [phone, computer, phone])
      await target.sync()
    expect(await amounts(phone, mine)).toEqual([7, 100])
    expect(await amounts(computer, mine)).toEqual([7, 100])
  })
})

describe('primo collegamento', () => {
  /** Un telefono già usato senza server, con le categorie suggerite. */
  async function used() {
    const phone = await device(0, [])
    const [local] = await phone.spaces.list()
    const suggestion = { id: '5f0c1c1e-0001-4000-8000-000000000001', name: 'Spesa', color: 'teal', icon: 'tag' }
    await phone.categories.addSuggested(local!.id, [suggestion])
    const own = await phone.categories.create(local!.id, { name: 'Moto', color: 'red', icon: 'car' })
    const [spesa] = await phone.categories.list()
    await phone.expenses.create({ date: '2025-03-05', amountCents: 11, categoryId: spesa!.id })
    const placed = await phone.expenses.create({ date: '2025-03-06', amountCents: 22, categoryId: own.id })
    await phone.places.attachPosition(placed.id, { latitude: 45, longitude: 9, accuracy: 10 })
    return { phone, local: local! }
  }

  it('le spese del telefono non finiscono da sole nello spazio condiviso', async () => {
    const { computer } = await pair()
    const { phone, local } = await used()
    server.setAccess(phone.id, [home.id])
    await phone.sync()
    await computer.sync()

    expect((await phone.spaces.list()).map(({ id }) => id)).toEqual([local.id, home.id])
    expect((await phone.spaces.listMergeable()).map(({ id }) => id)).toEqual([local.id])
    expect(await amounts(computer)).toEqual([100])
    expect(await phone.pending()).toBe(0)
  })

  it('unendole a uno spazio non si duplicano le categorie con lo stesso nome', async () => {
    const { computer } = await pair()
    const { phone, local } = await used()
    server.setAccess(phone.id, [home.id])
    await phone.sync()
    await phone.spaces.merge(local.id, home.id)
    await phone.sync()
    await computer.sync()

    expect((await phone.spaces.list()).map(({ id }) => id)).toEqual([home.id])
    expect(await amounts(computer)).toEqual([11, 22, 100])
    expect((await computer.categories.list()).map(({ name }) => name).sort()).toEqual(['Moto', 'Spesa'])
    expect(await phone.places.list()).toMatchObject([{ expenseCount: 1 }])
  })

  it('lo stesso telefono scollegato e ricollegato ritrova i suoi spazi senza doppioni', async () => {
    const { phone, computer, categoryId } = await pair()
    await detachSpaces(phone.database)
    await phone.expenses.create({ date: '2025-03-05', amountCents: 5, categoryId })
    expect(await phone.pending()).toBe(0)

    await phone.sync()
    await computer.sync()
    expect(await phone.spaces.list()).toHaveLength(1)
    expect(await amounts(computer)).toEqual([5, 100])
  })
})

describe('spese previste', () => {
  it('la stessa scadenza pagata offline su due dispositivi crea una sola spesa', async () => {
    const { phone, computer, categoryId } = await pair()
    await phone.planned.create({ name: 'Bollo', amountCents: 50, categoryId, dueDate: '2025-03-10', repeatMonths: 12 })
    await phone.sync()
    await computer.sync()

    for (const [target, amountCents] of [[phone, 60], [computer, 70]] as const) {
      const [bill] = await target.planned.list(home.id)
      await target.planned.pay(bill!, { date: '2025-03-10', amountCents })
    }
    for (const target of [phone, computer, phone])
      await target.sync()

    // Vince la conferma più recente
    for (const target of [phone, computer]) {
      expect(await amounts(target)).toEqual([70, 100])
      expect(await target.planned.list(home.id)).toMatchObject([{ dueDate: '2026-03-10', amountCents: 70 }])
    }
  })

  it('unendo gli spazi passano a quello di arrivo', async () => {
    const phone = await device(0, [])
    const [local] = await phone.spaces.list()
    const { id: categoryId } = await category(phone, 'Auto', local as never)
    await phone.planned.create({ name: 'Bollo', amountCents: 50, categoryId, dueDate: '2025-03-10', repeatMonths: 12 })
    server.setAccess(phone.id, [home.id])
    await phone.sync()
    await phone.spaces.merge(local!.id, home.id)
    expect(await phone.planned.list(home.id)).toMatchObject([{ name: 'Bollo' }])
    await phone.sync()
    expect(server.pull(home.id, 0).changes.map(({ table }) => table)).toEqual(['categories', 'planned_expenses'])
  })
})

it('i luoghi non lasciano il dispositivo e non vengono persi', async () => {
  const { phone, computer, id } = await pair()
  await phone.places.attachPosition(id, { latitude: 45, longitude: 9, accuracy: 10 })
  // Il luogo è solo un dato locale: non crea modifiche da inviare
  expect(await phone.pending()).toBe(0)
  const [place] = await phone.places.list()
  await phone.sync()
  await computer.sync()
  expect((await computer.expenses.get(id))!.placeId).toBeNull()

  await computer.expenses.update(id, { note: 'ok' })
  await computer.sync()
  await phone.sync()
  expect(await phone.expenses.get(id)).toMatchObject({ note: 'ok', placeId: place!.id })
})

describe('server', () => {
  it('aggiornandosi porta i dati esistenti in un primo spazio, accessibile a chi era già collegato', () => {
    const old = new DatabaseSync(':memory:')
    const path = join(import.meta.dirname, 'fixtures/server-v1.sql')
    old.exec(readFileSync(path, 'utf8'))
    const upgraded = createServerStore(old, tick)

    expect(upgraded.spaces()).toMatchObject([{ id: LEGACY_SPACE_ID, name: 'Personale' }])
    expect(upgraded.devices()).toMatchObject([{ name: 'Telefono', spaces: [LEGACY_SPACE_ID] }])
    expect(upgraded.pull(LEGACY_SPACE_ID, 0).changes.map(({ table }) => table)).toEqual(['categories', 'expenses'])
    // Chi era già allineato non riscarica nulla
    expect(upgraded.pull(LEGACY_SPACE_ID, 2)).toMatchObject({ changes: [], reset: false })
    expect(createServerStore(new DatabaseSync(':memory:')).spaces()).toEqual([])
  })

  it('uno spazio esportato ed eliminato si può ricreare dal file', async () => {
    const { phone } = await pair()
    const content = server.exportSpace(home.id)!
    server.deleteSpace(home.id)
    expect(server.import(content, { dryRun: true })).toMatchObject({ added: 2, sources: [{ target: 'new' }] })
    server.import(content, { dryRun: false })
    expect(server.spaces()).toMatchObject([{ id: home.id, name: 'Casa' }])
    server.setAccess(phone.id, [home.id])
    await phone.sync()
    expect(await amounts(phone)).toEqual([100])
  })

  it('il codice vale una volta sola e per pochi minuti', () => {
    const first = server.createPairingCode([home.id])
    const { token } = server.pair(first.code, 'Telefono')!
    expect(server.authenticate(token)?.name).toBe('Telefono')
    expect(server.pair(first.code, 'Altro')).toBeNull()

    const second = server.createPairingCode([home.id])
    time = second.expiresAt
    expect(server.pair(second.code, 'Altro')).toBeNull()
  })

  it('revoca un dispositivo senza toccare gli altri', () => {
    const [first, second] = ['A', 'B'].map(name => server.pair(server.createPairingCode([home.id]).code, name)!)
    server.revoke(first!.deviceId)
    expect(server.authenticate(first!.token)).toBeNull()
    expect(server.authenticate(second!.token)).not.toBeNull()
    expect(server.devices().map(({ name }) => name)).toEqual(['B'])
  })

  it('rifiuta dati non validi e annulla tutto l\'invio', () => {
    const base = { id: '5f0c1c1e-0001-4000-8000-000000000001', createdAt: 1, updatedAt: 1, deletedAt: null }
    const valid = { ...base, table: 'categories', values: { name: 'A', color: 'teal', icon: 'tag', position: 0 } }

    expect(() => parseChange({ ...valid, table: 'devices' })).toThrow('Unknown table')
    expect(() => parseChange({ ...valid, table: 'constructor' })).toThrow('Unknown table')
    expect(() => parseChange({ ...valid, id: '\' OR 1' })).toThrow('Invalid metadata')
    expect(() => parseChange({ ...valid, values: { ...valid.values, color: 'red;x' } })).toThrow('categories.color')

    const orphan = { ...base, table: 'expenses', values: { date: '2025-03-04', amount_cents: 1, note: '', category_id: '5f0c1c1e-0009-4000-8000-000000000009', generation: 0 } }
    expect(() => server.push(home.id, [valid, orphan].map(parseChange))).toThrow('FOREIGN KEY')
    expect(server.pull(home.id, 0).changes).toEqual([])
  })
})
