import initSqlJs from 'sql.js'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRepositories, type Repositories } from '~/database'
import { createDatabase, type Database } from '~/database/database'
import { openSqlJs, type DatabaseStorage } from '~/database/drivers/sqljs'
import { migrate, migrations } from '~/database/migrations'
import { LEGACY_SPACE_ID } from '#shared/utils/schema'
import { monthRange } from '#shared/utils/date'
import type { Position } from '#shared/utils/places'

const sql = await initSqlJs()

let database: Database
let repositories: Repositories
let spaceId: string

async function open(storage?: DatabaseStorage) {
  const opened = createDatabase(await openSqlJs(sql, storage))
  await migrate(opened)
  return opened
}

const category = (name = 'Spesa') => repositories.categories.create(spaceId, { name, color: 'teal', icon: 'cart' })

beforeEach(async () => {
  database = await open()
  repositories = createRepositories(database)
  spaceId = (await repositories.spaces.list())[0]!.id
})

describe('transazioni', () => {
  it('annulla tutto se un passaggio fallisce', async () => {
    await expect(database.transaction(async (tx) => {
      await tx.run('INSERT INTO settings VALUES (?, ?)', ['a', '1'])
      throw new Error('stop')
    })).rejects.toThrow('stop')

    expect(await database.query('SELECT * FROM settings')).toEqual([])
  })

  it('non mescola le scritture esterne con una transazione in corso', async () => {
    const failing = database.transaction(async (tx) => {
      await tx.run('INSERT INTO settings VALUES (?, ?)', ['dentro', '1'])
      await new Promise(resolve => setTimeout(resolve, 5))
      throw new Error('stop')
    })
    const outside = database.run('INSERT INTO settings VALUES (?, ?)', ['fuori', '1'])

    await expect(failing).rejects.toThrow('stop')
    await outside
    expect(await database.query('SELECT key FROM settings')).toEqual([{ key: 'fuori' }])
  })
})

describe('migrazioni', () => {
  it('si possono rieseguire senza effetti', async () => {
    await migrate(database)
    expect(await database.query('SELECT version FROM schema_migrations')).toHaveLength(migrations.length)
  })

  it('annulla per intero una migrazione che fallisce', async () => {
    const broken = [{ version: 99, statements: ['CREATE TABLE extra (id TEXT)', 'NON VALIDO'] }]

    await expect(migrate(database, broken)).rejects.toThrow()
    expect(await database.query('SELECT name FROM sqlite_master WHERE name = ?', ['extra'])).toEqual([])
  })
})

describe('aggiornamento di un database già in uso', () => {
  async function previous(connection: unknown) {
    const old = createDatabase(await openSqlJs(sql))
    await migrate(old, migrations.filter(({ version }) => version < 3))
    await old.run('INSERT INTO categories VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', ['c1', 'Spesa', 'teal', 'tag', 0, 1, 1, null, 1])
    for (const [id, cents, deleted] of [['e1', 100, null], ['e2', 250, null], ['e3', 999, 5]] as const)
      await old.run('INSERT INTO expenses VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, '2025-03-04', cents, 'nota', 'c1', null, 1, 1, deleted, 1])
    await createRepositories(old).settings.set('sync.connection', connection)
    await createRepositories(old).settings.set('sync.cursor', 7)
    await migrate(old)
    return { old, ...createRepositories(old) }
  }

  it('porta tutto nello spazio personale, senza perdere nulla', async () => {
    const { old, spaces, expenses, categories } = await previous(null)
    const [space, ...others] = await spaces.list()

    expect(others).toEqual([])
    expect(space).toMatchObject({ name: '', isRemote: false, isRevoked: false })
    expect(space!.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/)
    expect((await expenses.list({ spaceId: space!.id, ...monthRange(2025, 3) })).map(({ amountCents, note }) => [amountCents, note]).sort())
      .toEqual([[100, 'nota'], [250, 'nota']])
    expect(await categories.list()).toMatchObject([{ id: 'c1', spaceId: space!.id }])
    expect(await old.query('SELECT id FROM expenses WHERE deleted_at IS NOT NULL AND space_id = ?', [space!.id])).toHaveLength(1)
  })

  it('se un server è già collegato usa lo stesso spazio e riparte dallo stesso punto', async () => {
    const { old } = await previous({ url: 'http://localhost', token: 'x' })
    expect(await old.query('SELECT id, is_remote, cursor FROM spaces')).toEqual([{ id: LEGACY_SPACE_ID, is_remote: 1, cursor: 7 }])
  })

  it('le previsioni già inserite mettono da parte da quando sono state create', async () => {
    const old = createDatabase(await openSqlJs(sql))
    await migrate(old, migrations.filter(({ version }) => version < 6))
    const [space] = await old.query<{ id: string }>('SELECT id FROM spaces')
    await old.run('INSERT INTO categories (id, space_id, name, color, icon, position, created_at, updated_at) VALUES (\'c1\', ?, \'Auto\', \'red\', \'car\', 0, 1, 1)', [space!.id])
    await old.run(`INSERT INTO planned_expenses (id, space_id, name, amount_cents, category_id, due_date, due_day, repeat_months, created_at, updated_at)
      VALUES ('p1', ?, 'Bollo', 5, 'c1', '2027-08-10', 10, 12, ?, 1)`, [space!.id, Date.UTC(2026, 11, 29, 12)])
    await migrate(old)
    expect(await createRepositories(old).planned.list(space!.id)).toMatchObject([{ name: 'Bollo', savingFrom: '2026-12-29' }])
  })

  it('togliendo conti e trasferimenti le spese restano tutte, comprese quelle trasformate', async () => {
    const old = createDatabase(await openSqlJs(sql))
    await migrate(old, migrations.filter(({ version }) => version < 4))
    const [space] = await old.query<{ id: string }>('SELECT id FROM spaces')
    const insert = (table: string, row: Record<string, string | number | null>) => {
      const values = { space_id: space!.id, created_at: 1, updated_at: 5, ...row }
      return old.run(`INSERT INTO ${table} (${Object.keys(values).join(', ')}) VALUES (${Object.keys(values).map(() => '?').join(', ')})`, Object.values(values))
    }

    await old.run('INSERT INTO places VALUES (?, ?, 45, 9, 100, 0, 1, 1, NULL, NULL)', ['l1', 'Bar'])
    await insert('categories', { id: 'c1', name: 'Prelievi', color: 'teal', icon: 'tag', position: 0 })
    await insert('people', { id: 'p1', name: 'Anna', color: 'teal', share: 1, position: 0 })
    for (const id of ['a1', 'a2'])
      await insert('accounts', { id, name: id, color: 'blue', icon: 'wallet', owner_id: 'p1', position: 0 })

    const expense = { date: '2025-03-04', note: 'nota', category_id: 'c1', account_id: 'a1' }
    const transfer = { date: '2025-03-04', note: 'nota', from_account_id: 'a1', to_account_id: 'a2' }
    await insert('expenses', { ...expense, id: 'normale', amount_cents: 1, split: '{"p1":1}', place_id: 'l1', synced_version: 5 })
    await insert('expenses', { ...expense, id: 'eliminata', amount_cents: 2, deleted_at: 5 })
    await insert('expenses', { ...expense, id: 'trasformata', amount_cents: 3, deleted_at: 5, generation: 1 })
    // Corretta dopo la trasformazione
    await insert('transfers', { ...transfer, id: 'trasformata', amount_cents: 30 })
    await insert('expenses', { ...expense, id: 'annullata', amount_cents: 4, generation: 2 })
    await insert('transfers', { ...transfer, id: 'annullata', amount_cents: 4, deleted_at: 5 })
    await insert('transfers', { ...transfer, id: 'a mano', amount_cents: 500 })
    await old.run('INSERT INTO settings VALUES (?, ?)', [`account.last.${space!.id}`, '"a1"'])
    await migrate(old)

    const { expenses, categories } = createRepositories(old)
    const list = await expenses.list({ spaceId: space!.id, ...monthRange(2025, 3) })
    expect(Object.fromEntries(list.map(({ id, amountCents }) => [id, amountCents]))).toEqual({ normale: 1, trasformata: 30, annullata: 4 })
    expect(list.every(({ note, categoryId }) => note === 'nota' && categoryId === 'c1')).toBe(true)
    expect(await old.query('SELECT place_id, synced_version FROM expenses WHERE id = \'normale\'')).toEqual([{ place_id: 'l1', synced_version: 5 }])
    expect(await old.query('SELECT generation, updated_at FROM expenses WHERE id = \'trasformata\'')).toEqual([{ generation: 2, updated_at: 6 }])
    expect(await old.query('SELECT id FROM expenses')).toHaveLength(4)

    // Lo schema è quello di un'installazione nuova, e i vincoli valgono ancora
    const schema = 'SELECT name, sql FROM sqlite_master ORDER BY name'
    expect(await old.query(schema)).toEqual(await database.query(schema))
    expect(await old.query('SELECT name FROM sqlite_master WHERE name IN (\'people\', \'accounts\', \'transfers\')')).toEqual([])
    expect(await old.query('SELECT key FROM settings')).toEqual([])
    expect(await old.query('PRAGMA foreign_key_check')).toEqual([])
    await expect(old.run('UPDATE expenses SET category_id = \'x\'')).rejects.toThrow('FOREIGN KEY')
    expect(await categories.list()).toHaveLength(1)
  })
})

describe('spese', () => {
  it('crea una spesa con ID universale e importo in centesimi', async () => {
    const { id: categoryId } = await category()
    const expense = await repositories.expenses.create({ date: '2025-03-04', amountCents: 1250, categoryId })

    expect(expense).toMatchObject({ date: '2025-03-04', amountCents: 1250, note: '', placeId: null, deletedAt: null })
    expect(expense.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) })).toEqual([expense])
  })

  it('modifica più campi insieme', async () => {
    const first = await category()
    const second = await category('Casa')
    const expense = await repositories.expenses.create({ date: '2025-03-04', amountCents: 1250, categoryId: first.id })
    const patch = { date: '2025-04-01', amountCents: 990, note: 'Bolletta', categoryId: second.id }

    const updated = await repositories.expenses.update(expense.id, patch)

    expect(updated).toMatchObject(patch)
    expect(updated.updatedAt).toBeGreaterThan(expense.updatedAt)
    expect(await repositories.expenses.list({ spaceId, ...monthRange(2025, 4) })).toEqual([updated])
  })

  it('non cambia la data di modifica se i valori sono uguali', async () => {
    const { id: categoryId } = await category()
    const expense = await repositories.expenses.create({ date: '2025-03-04', amountCents: 1250, categoryId })

    expect(await repositories.expenses.update(expense.id, { amountCents: 1250 })).toEqual(expense)
  })

  it('la data di modifica avanza anche se l\'orologio torna indietro', async () => {
    let time = 5000
    const clocked = createDatabase(await openSqlJs(sql), { now: () => time })
    await migrate(clocked)
    const { expenses, categories, spaces } = createRepositories(clocked)
    const { id: categoryId } = await categories.create((await spaces.list())[0]!.id, { name: 'Spesa', color: 'teal', icon: 'tag' })
    const expense = await expenses.create({ date: '2025-03-04', amountCents: 1, categoryId })
    expect(expense.updatedAt).toBe(5000)

    time = 1000
    expect((await expenses.update(expense.id, { amountCents: 2 })).updatedAt).toBe(5001)
  })

  it('assegna ogni spesa al mese giusto', async () => {
    const { id: categoryId } = await category()

    for (const date of ['2025-02-28', '2025-03-01', '2025-03-31', '2025-04-01'])
      await repositories.expenses.create({ date, amountCents: 100, categoryId })

    expect((await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) })).map(({ date }) => date)).toEqual(['2025-03-31', '2025-03-01'])
    expect(await repositories.expenses.totalsByCategory({ spaceId, ...monthRange(2025, 3) })).toEqual([{ categoryId, totalCents: 200 }])
  })

  it('elimina e ripristina', async () => {
    const { id: categoryId } = await category()
    const { id } = await repositories.expenses.create({ date: '2025-03-04', amountCents: 100, categoryId })

    await repositories.expenses.remove(id)
    expect(await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) })).toEqual([])
    expect(await repositories.expenses.totalsByCategory({ spaceId, ...monthRange(2025, 3) })).toEqual([])

    await repositories.expenses.restore(id)
    expect(await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) })).toHaveLength(1)
  })

  it('rifiuta valori non validi e categorie inesistenti', async () => {
    const { id: categoryId } = await category()
    const valid = { date: '2025-03-04', amountCents: 100, categoryId }

    await expect(repositories.expenses.create({ ...valid, date: '2025-02-30' })).rejects.toThrow('Invalid date')
    await expect(repositories.expenses.create({ ...valid, amountCents: 12.5 })).rejects.toThrow('Invalid amount')
    await expect(repositories.expenses.create({ ...valid, amountCents: -1 })).rejects.toThrow('Invalid amount')
    await expect(repositories.expenses.create({ ...valid, categoryId: 'nessuna' })).rejects.toThrow('Unknown category')
    expect(await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) })).toEqual([])
  })
})

describe('categorie', () => {
  it('mantiene l\'ordine di inserimento', async () => {
    await category('B')
    await category('A')
    expect((await repositories.categories.list()).map(({ name }) => name)).toEqual(['B', 'A'])
  })

  it('eliminandola conserva le sue spese', async () => {
    const { id: categoryId } = await category()
    await repositories.expenses.create({ date: '2025-03-04', amountCents: 100, categoryId })
    await repositories.categories.remove(categoryId)

    expect(await repositories.categories.list()).toEqual([])
    expect(await repositories.categories.list({ includeDeleted: true })).toHaveLength(1)
    expect(await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) })).toHaveLength(1)
  })

  it('eliminandola può spostare le spese altrove', async () => {
    const first = await category()
    const second = await category('Casa')
    await repositories.expenses.create({ date: '2025-03-04', amountCents: 100, categoryId: first.id })

    await expect(repositories.categories.remove(first.id, { moveExpensesTo: first.id })).rejects.toThrow('another active category')
    await repositories.categories.remove(first.id, { moveExpensesTo: second.id })

    expect((await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) }))[0]!.categoryId).toBe(second.id)
  })
})

describe('luoghi', () => {
  const shop = { latitude: 45.4642, longitude: 9.19, accuracy: 20 }
  // Circa 50 e 500 metri più a nord
  const near = { ...shop, latitude: 45.46465 }
  const far = { ...shop, latitude: 45.4687 }

  async function add(position: Position, note = '') {
    const [first] = await repositories.categories.list()
    const { id: categoryId } = first ?? await category()
    const expense = await repositories.expenses.create({ date: '2025-03-04', amountCents: 100, categoryId, note })
    await repositories.places.attachPosition(expense.id, position)
    return expense
  }

  it('raggruppa le spese vicine e separa quelle lontane', async () => {
    await add(shop)
    await add(near, 'ultima')
    await add(far)

    const [first, second] = await repositories.places.list()
    expect([first!.expenseCount, second!.expenseCount]).toEqual([2, 1])
    expect(first!.recent.map(({ note }) => note)).toContain('ultima')
  })

  it('ignora le posizioni poco precise e le spese già annullate', async () => {
    await add({ ...shop, accuracy: 2000 })
    const { id } = await repositories.expenses.create({ date: '2025-03-04', amountCents: 1, categoryId: (await repositories.categories.list())[0]!.id })
    await repositories.expenses.remove(id)
    await repositories.places.attachPosition(id, shop)
    expect(await repositories.places.list()).toEqual([])
  })

  it('propone promemoria solo per i luoghi abituali non ignorati', async () => {
    await add(shop)
    await add(shop)
    expect(await repositories.places.forReminders()).toEqual([])

    await add(shop)
    const [place] = await repositories.places.list()
    await repositories.places.update(place!.id, { name: ' Esselunga ' })
    expect(await repositories.places.forReminders()).toMatchObject([{ id: place!.id, name: 'Esselunga', categoryName: 'Spesa' }])

    expect((await repositories.places.update(place!.id, { ignored: true }))!.ignored).toBe(true)
    expect(await repositories.places.forReminders()).toEqual([])
  })

  it('eliminando un luogo cancella davvero la posizione e conserva le spese', async () => {
    const { id } = await add(shop)
    await add(far)
    const place = (await repositories.expenses.get(id))!.placeId!
    await repositories.places.remove(place)

    expect(await database.query('SELECT * FROM places WHERE id = ?', [place])).toEqual([])
    expect((await repositories.expenses.get(id))!.placeId).toBeNull()

    await repositories.places.removeAll()
    expect(await database.query('SELECT * FROM places')).toEqual([])
    expect(await repositories.expenses.list({ spaceId, ...monthRange(2025, 3) })).toHaveLength(2)
    expect(await repositories.places.update(place, { ignored: true })).toBeNull()
  })
})

it('una spesa non accetta la categoria di un altro spazio', async () => {
  const other = '00000000-0000-4000-8000-000000000009'
  await database.run('INSERT INTO spaces (id, name, color, icon) VALUES (?, ?, ?, ?)', [other, 'Casa', 'blue', 'house'])
  const foreign = await repositories.categories.create(other, { name: 'X', color: 'blue', icon: 'tag' })
  const { id } = await repositories.expenses.create({ date: '2025-03-04', amountCents: 1, categoryId: (await category()).id })

  await expect(repositories.expenses.update(id, { categoryId: foreign.id })).rejects.toThrow('another space')
})

describe('impostazioni', () => {
  it('sovrascrive le impostazioni', async () => {
    expect(await repositories.settings.get('locale')).toBeUndefined()
    await repositories.settings.set('locale', 'it')
    await repositories.settings.set('locale', 'en')
    expect(await repositories.settings.get('locale')).toBe('en')
  })
})

describe('salvataggio sul web', () => {
  function memoryStorage() {
    let data: Uint8Array | undefined
    let revision = 0
    let queue: Promise<unknown> = Promise.resolve()

    return {
      failing: false,
      revision: async () => revision ? String(revision) : undefined,
      load: async () => data,
      async save(next: Uint8Array) {
        if (this.failing)
          throw new Error('quota')

        data = next
        return String(++revision)
      },
      lock<T>(work: () => Promise<T>) {
        const result = queue.then(work)
        queue = result.catch(() => {})
        return result
      }
    }
  }

  it('ritrova i dati e mantiene i vincoli dopo il salvataggio', async () => {
    const storage = memoryStorage()
    await createRepositories(await open(storage)).settings.set('locale', 'en')

    const reopened = createRepositories(await open(storage))
    expect(await reopened.settings.get('locale')).toBe('en')
    await expect(reopened.categories.create('nessuno', { name: 'A', color: 'teal', icon: 'tag' })).rejects.toThrow('FOREIGN KEY')
  })

  it('due schede non si sovrascrivono a vicenda', async () => {
    const storage = memoryStorage()
    const first = createRepositories(await open(storage))
    const second = createRepositories(await open(storage))

    await Promise.all([first.settings.set('a', 1), second.settings.set('b', 2)])

    expect(await first.settings.get('b')).toBe(2)
    expect(await second.settings.get('a')).toBe(1)
  })

  it('se il salvataggio fallisce non mostra dati mai salvati', async () => {
    const storage = memoryStorage()
    const { settings } = createRepositories(await open(storage))
    await settings.set('a', 1)

    storage.failing = true
    await expect(settings.set('a', 2)).rejects.toThrow('quota')
    expect(await settings.get('a')).toBe(1)
  })
})
