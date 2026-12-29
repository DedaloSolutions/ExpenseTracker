import { DatabaseSync } from 'node:sqlite'
import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import { createRepositories } from '~/database'
import { createDatabase } from '~/database/database'
import { openSqlJs } from '~/database/drivers/sqljs'
import { migrate } from '~/database/migrations'
import { countPending } from '~/sync/engine'
import { parseBackup } from '#shared/utils/backup'
import { createServerStore } from '../../server/utils/store'

const sql = await initSqlJs()
const always = { from: '0000-01-01', to: '9999-12-31' }

async function app() {
  const database = createDatabase(await openSqlJs(sql))
  await migrate(database)
  const repositories = createRepositories(database)
  return { ...repositories, database, spaceId: (await repositories.spaces.list())[0]!.id }
}

type App = Awaited<ReturnType<typeof app>>

async function withData() {
  const source = await app()
  const { id: categoryId } = await source.categories.create(source.spaceId, { name: 'Spesa', color: 'teal', icon: 'tag' })
  const kept = await source.expenses.create({ date: '2025-03-04', amountCents: 1250, categoryId, note: 'Pane "buono"\nè' })
  const removed = await source.expenses.create({ date: '2025-03-05', amountCents: 999, categoryId })
  await source.expenses.remove(removed.id)
  return { source, categoryId, kept }
}

// Un ripristino su un dispositivo vuoto conserva lo spazio del file, quindi l'ID può cambiare
const list = async (target: App) => target.expenses.list({ spaceId: (await target.spaces.list())[0]!.id, ...always })
const error = (content: string) => {
  try {
    parseBackup(content)
  } catch (reason) {
    const { kind, table, position } = reason as Record<string, unknown>
    return { kind, table, position }
  }
}

describe('backup', () => {
  it('ricrea gli stessi dati su un dispositivo vuoto, compreso lo spazio', async () => {
    const { source } = await withData()
    const target = await app()
    const content = await source.backup.export()

    expect(await target.backup.preview(content)).toMatchObject({ isLegacy: false, expenses: 1, categories: 1, totalCents: 1250, added: 3 })
    expect(await list(target)).toEqual([])

    await target.backup.import(content)
    expect(await list(target)).toEqual(await list(source))
    expect(await target.categories.list()).toEqual(await source.categories.list())
    expect(await target.spaces.list()).toEqual(await source.spaces.list())
    // Senza un server non c'è nulla in attesa
    expect(await countPending(target.database)).toBe(0)

    // Ripetere l'import non ha effetti
    expect(await target.backup.import(content)).toMatchObject({ added: 0, updated: 0, unchanged: 3 })
    expect(await list(target)).toHaveLength(1)
  })

  it('tra due versioni della stessa spesa conserva la più recente', async () => {
    const { source, kept } = await withData()
    const old = await source.backup.export()
    await source.expenses.update(kept.id, { amountCents: 2000 })
    const recent = await source.backup.export()

    expect(await source.backup.import(old)).toMatchObject({ updated: 0 })
    expect((await list(source))[0]!.amountCents).toBe(2000)

    const target = await app()
    await target.backup.import(old)
    expect(await target.backup.import(recent)).toMatchObject({ added: 0, updated: 1 })
    expect((await list(target))[0]!.amountCents).toBe(2000)
  })

  it('rifiuta il file intero se una sola riga non è valida', async () => {
    const { source } = await withData()
    const backup = JSON.parse(await source.backup.export())
    const target = await app()
    const altered = (change: (data: typeof backup) => void) => {
      const copy = structuredClone(backup)
      change(copy)
      return JSON.stringify(copy)
    }

    expect(error('non json')).toMatchObject({ kind: 'unreadable' })
    expect(error('null')).toMatchObject({ kind: 'unknown' })
    expect(error('{"categories": []}')).toMatchObject({ kind: 'unknown' })
    expect(error(altered(data => data.version = 5))).toMatchObject({ kind: 'newer' })
    expect(error(altered(data => data.spaces[0].expenses[1].amount_cents = 1.5))).toEqual({ kind: 'invalid', table: 'expenses', position: 2 })
    expect(error(altered(data => data.spaces[0].expenses[1] = null))).toEqual({ kind: 'invalid', table: 'expenses', position: 2 })
    expect(error(altered(data => data.spaces[0].expenses[1].id = data.spaces[0].expenses[0].id))).toEqual({ kind: 'invalid', table: 'expenses', position: 2 })

    await expect(target.backup.import(altered(data => data.spaces[0].categories = []))).rejects.toMatchObject({ kind: 'invalid', table: 'expenses' })
    expect(await target.categories.list({ includeDeleted: true })).toEqual([])
  })
})

describe('backup e spazi', () => {
  const casa = '00000000-0000-4000-8000-0000000000aa'

  async function withTwoSpaces() {
    const { source } = await withData()
    await source.database.run('INSERT INTO spaces (id, name, color, icon) VALUES (?, ?, ?, ?)', [casa, 'Casa', 'blue', 'house'])
    const { id: categoryId } = await source.categories.create(casa, { name: 'Bollette', color: 'red', icon: 'zap' })
    await source.expenses.create({ date: '2025-03-09', amountCents: 777, categoryId })
    return source
  }

  it('esporta e ricrea tutti gli spazi', async () => {
    const source = await withTwoSpaces()
    const target = await app()
    await target.backup.import(await source.backup.export())

    expect(await target.spaces.list()).toEqual(await source.spaces.list())
    expect(await target.categories.list()).toEqual(await source.categories.list())
    expect(await target.expenses.list({ spaceId: casa, ...always })).toEqual(await source.expenses.list({ spaceId: casa, ...always }))
  })

  it('lo stesso file può entrare in due spazi senza conflitti, e ripeterlo non crea doppioni', async () => {
    const { source } = await withData()
    const content = await source.backup.export()
    const target = await withTwoSpaces()
    const [, mine] = [casa, (await target.spaces.list()).find(({ id }) => id !== casa)!.id]

    for (const [spaceId, count] of [[casa, 2], [mine, 2]] as const) {
      const options = { targets: [spaceId] }
      expect(await target.backup.import(content, options)).toMatchObject({ updated: 0 })
      expect(await target.backup.import(content, options)).toMatchObject({ added: 0, updated: 0 })
      expect(await target.expenses.list({ spaceId, ...always })).toHaveLength(count)
      // "Spesa" esisteva già nello spazio personale: non viene duplicata
      expect((await target.categories.list()).filter(category => category.spaceId === spaceId && category.name === 'Spesa')).toHaveLength(1)
    }
  })

  it('accetta i file precedenti alle spese previste, e rifiuta una previsione non valida', async () => {
    const { source, categoryId } = await withData()
    await source.planned.create({ name: 'Bollo', amountCents: 100, categoryId, dueDate: '2025-05-31', repeatMonths: 12 })
    const content = await source.backup.export()
    const target = await app()
    await target.backup.import(content)
    expect(await target.planned.list((await target.spaces.list())[0]!.id)).toEqual(await source.planned.list(source.spaceId))

    const file = JSON.parse(content)
    file.spaces[0].planned_expenses[0].due_day = 32
    expect(error(JSON.stringify(file))).toEqual({ kind: 'invalid', table: 'planned_expenses', position: 1 })
    file.spaces[0].planned_expenses[0].due_day = 31
    // Una versione precedente non aveva il giorno da cui si mette da parte: vale quello di creazione
    delete file.spaces[0].planned_expenses[0].saving_from
    expect(parseBackup(JSON.stringify(file)).sources[0]!.changes.at(-1)!.values.saving_from).toBe((await source.planned.list(source.spaceId))[0]!.savingFrom)
    delete file.spaces[0].planned_expenses
    expect(await (await app()).backup.import(JSON.stringify({ ...file, version: 3 }))).toMatchObject({ added: 3 })
  })

  it('accetta i file della versione con conti e trasferimenti, senza perdere spese', async () => {
    const { source, kept } = await withData()
    const file = JSON.parse(await source.backup.export())
    const [space] = file.spaces
    const row = { created_at: 1, updated_at: 1, deleted_at: null }
    const [spent] = space.expenses
    space.expenses[0] = { ...spent, account_id: 'a1', split: null, deleted_at: spent.updated_at, generation: 1 }
    const v2 = {
      ...file,
      version: 2,
      spaces: [{
        ...space,
        people: [],
        accounts: [{ ...row, id: 'a1', name: 'Hype' }],
        transfers: [{ ...row, id: kept.id, date: spent.date, amount_cents: 1300, note: 'prelievo' }, { ...row, id: 'a mano', amount_cents: 5 }]
      }]
    }

    const target = await app()
    expect(await target.backup.import(JSON.stringify(v2))).toMatchObject({ expenses: 1, totalCents: 1300, added: 3 })
    expect(await list(target)).toMatchObject([{ id: kept.id, amountCents: 1300, note: 'prelievo' }])
  })
})

describe('file della vecchia app', () => {
  const dump = {
    categories: [{ id: 1, name: 'Supermercato' }, { id: 4, name: ' Varie ' }],
    expenses: [
      // Mezzanotte italiana, ora legale e solare: in UTC è ancora il giorno prima
      { id: 1, date: '2025-06-30T22:00:00.000Z', price: 12.5, notes: 'Frutta', categoryId: 1 },
      { id: 2, date: '2025-01-31T23:00:00.000Z', price: 19.99, notes: '', categoryId: 4 },
      { id: 3, date: '2025-02-10T11:30:00.000Z', price: '7,1', notes: null, categoryId: 4 },
      { id: 7, date: '2025-02-11', price: 3, notes: '', categoryId: 99 }
    ]
  }

  it('converte giorni, importi e categorie', async () => {
    const target = await app()
    const summary = await target.backup.import(JSON.stringify(dump))

    expect(summary).toMatchObject({
      isLegacy: true,
      expenses: 4,
      totalCents: 4259,
      months: [
        { month: '2025-07', count: 1, totalCents: 1250 },
        { month: '2025-02', count: 3, totalCents: 3009 }
      ],
      notes: { withoutCategory: 1, withoutAmount: 0, rounded: 0 }
    })
    expect((await list(target)).map(({ date, amountCents, note }) => [date, amountCents, note])).toEqual([
      ['2025-07-01', 1250, 'Frutta'], ['2025-02-11', 300, ''], ['2025-02-10', 710, ''], ['2025-02-01', 1999, '']
    ])
    expect((await target.categories.list()).map(({ name, icon }) => [name, icon])).toEqual([
      ['Senza categoria', 'tag'], ['Supermercato', 'shopping-cart'], ['Varie', 'tag']
    ])
  })

  it('lascia al loro giorno le spese inserite di sera', async () => {
    const target = await app()
    const at = (id: number, date: string) => ({ id, date, price: id, notes: '', categoryId: 1 })
    await target.backup.import(JSON.stringify({ ...dump, expenses: [
      // La vecchia app sommava il fuso: l'ora scritta è già quella italiana
      at(1, '2025-07-31T23:03:50.616Z'),
      at(2, '2025-01-31T23:30:12.045Z'),
      // Giorno scelto dal calendario
      at(3, '2025-08-05T00:00:00.000Z')
    ] }))

    expect((await list(target)).map(({ date, amountCents }) => [date, amountCents])).toEqual([
      ['2025-08-05', 300], ['2025-07-31', 100], ['2025-01-31', 200]
    ])
  })

  it('si può ricaricare: aggiunge le novità senza doppioni e senza toccare ciò che è stato modificato qui', async () => {
    const target = await app()
    await target.backup.import(JSON.stringify(dump))
    expect(await target.backup.import(JSON.stringify(dump))).toMatchObject({ added: 0, updated: 0, missing: 0 })

    const first = (await list(target)).find(({ note }) => note === 'Frutta')!
    await target.expenses.update(first.id, { note: 'Frutta e verdura' })

    // Nel frattempo la vecchia app è stata ancora usata
    const later = structuredClone(dump)
    later.expenses[0]!.price = 99
    later.expenses[1]!.price = 25
    later.expenses[2] = { id: 8, date: '2025-03-01T12:00:00.000Z', price: 1, notes: 'Nuova', categoryId: 1 }

    expect(await target.backup.import(JSON.stringify(later))).toMatchObject({ added: 1, updated: 1, missing: 1 })
    expect((await list(target)).map(({ amountCents }) => amountCents).sort((a, b) => a - b)).toEqual([100, 300, 710, 1250, 2500])
    expect(await target.backup.import(JSON.stringify(later))).toMatchObject({ added: 0, updated: 0 })
  })

  it.each([
    ['data', { date: 'ieri' }],
    ['importo', { price: 'dodici' }],
    ['importo negativo', { price: -1 }],
    ['numero', { id: 'x' }]
  ])('segnala la riga con %s non valido', (_, change) => {
    const content = JSON.stringify({ ...dump, expenses: [dump.expenses[0], { ...dump.expenses[1], ...change }] })
    expect(error(content)).toEqual({ kind: 'invalid', table: 'expenses', position: 2 })
  })

  it('importato sul server arriva ai dispositivi', () => {
    const server = createServerStore(new DatabaseSync(':memory:'))
    const { id } = server.createSpace({ name: 'Papà', color: 'blue', icon: 'user' })
    const content = JSON.stringify(dump)

    expect(server.import(content, { dryRun: true })).toMatchObject({ added: 7 })
    expect(server.pull(id, 0).changes).toHaveLength(0)

    server.import(content, { dryRun: false })
    expect(server.pull(id, 0).changes).toHaveLength(7)
    expect(server.import(content, { dryRun: false })).toMatchObject({ added: 0, updated: 0 })
  })
})
