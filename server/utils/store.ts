import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { createBackup, parseBackup, planImport, rowColumns, type ImportSummary, type SpaceRows } from '#shared/utils/backup'
import { LEGACY_SPACE_ID, entityTables, plannedSavingColumn, plannedTable } from '#shared/utils/schema'
import { SYNC_PAGE_SIZE, changeFromRow, isNewer, syncReferences, syncTableNames, syncTables, type PairResponse, type PullResponse, type PushResponse, type RemoteSpace, type SpacesResponse, type SyncChange } from '#shared/utils/sync'

export interface Device {
  id: string
  name: string
  createdAt: number
  lastSeenAt: number | null
}

export interface DeviceAccess extends Device {
  /** ID degli spazi a cui può accedere */
  spaces: string[]
}

export type SpaceInput = Pick<RemoteSpace, 'name' | 'color' | 'icon'>

export interface AdminCredentials {
  username: string
  passwordHash: string
  /** Vero finché la password è quella iniziale */
  mustChange: boolean
}

type Row = Record<string, string | number | null>

const PAIRING_DURATION = 5 * 60_000
// Senza caratteri che si confondono, come 0/O e 1/I
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const HAS_DATA = 'EXISTS (SELECT 1 FROM categories) OR EXISTS (SELECT 1 FROM devices)'

const migrations = [
  [
    ...entityTables,
    // Ordine di arrivo sul server: è il cursore usato dai dispositivi
    ...['categories', 'expenses'].flatMap(table => [
      `ALTER TABLE ${table} ADD COLUMN seq INTEGER NOT NULL DEFAULT 0`,
      `CREATE INDEX ${table}_seq ON ${table}(seq)`
    ]),
    `CREATE TABLE devices (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      last_seen_at INTEGER
    )`,
    'CREATE TABLE pairing_codes (code_hash TEXT PRIMARY KEY NOT NULL, expires_at INTEGER NOT NULL)'
  ],
  [
    `CREATE TABLE spaces (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL CHECK (length(trim(name)) > 0),
      color TEXT NOT NULL,
      icon TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    // Una colonna aggiunta a una tabella piena non può essere obbligatoria: lo garantisce il codice
    'ALTER TABLE categories ADD COLUMN space_id TEXT REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED',
    'ALTER TABLE expenses ADD COLUMN space_id TEXT REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED',
    'ALTER TABLE expenses ADD COLUMN generation INTEGER NOT NULL DEFAULT 0',
    'DROP INDEX categories_seq',
    'DROP INDEX expenses_seq',
    ...['categories', 'expenses'].map(table => `CREATE INDEX ${table}_space_seq ON ${table}(space_id, seq)`),
    `CREATE TABLE device_spaces (
      device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
      PRIMARY KEY (device_id, space_id)
    )`,
    // Dice ai dispositivi quali copie cancellare, vedi SpacesResponse
    `CREATE TABLE removed_access (
      device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      space_id TEXT NOT NULL,
      PRIMARY KEY (device_id, space_id)
    )`,
    // I dati già presenti, e i dispositivi che li usano, passano a un primo spazio
    `INSERT INTO spaces SELECT '${LEGACY_SPACE_ID}', 'Personale', 'teal', 'user', 0 WHERE ${HAS_DATA}`,
    'UPDATE categories SET space_id = (SELECT id FROM spaces)',
    'UPDATE expenses SET space_id = (SELECT id FROM spaces)',
    'INSERT INTO device_spaces SELECT devices.id, spaces.id FROM devices, spaces',
    'DELETE FROM pairing_codes',
    'ALTER TABLE pairing_codes ADD COLUMN space_ids TEXT NOT NULL DEFAULT \'[]\'',
    // Una sola riga: l'amministratore è uno solo
    `CREATE TABLE admin (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      must_change INTEGER NOT NULL
    )`
  ],
  [
    plannedTable,
    'ALTER TABLE planned_expenses ADD COLUMN seq INTEGER NOT NULL DEFAULT 0',
    'CREATE INDEX planned_expenses_space_seq ON planned_expenses(space_id, seq)'
  ],
  plannedSavingColumn
]

// Codici e token sono casuali e lunghi: un hash semplice basta a non conservarli in chiaro
const hash = (value: string) => createHash('sha256').update(value).digest('hex')

export function createServerStore(database: DatabaseSync, now: () => number = Date.now) {
  function transaction<T>(work: () => T): T {
    database.exec('BEGIN IMMEDIATE')

    try {
      const result = work()
      database.exec('COMMIT')
      return result
    } catch (error) {
      if (database.isTransaction)
        database.exec('ROLLBACK')

      throw error
    }
  }

  const version = database.prepare('PRAGMA user_version').get()!.user_version as number

  for (const [index, statements] of migrations.entries()) {
    if (index >= version)
      transaction(() => {
        statements.forEach(statement => database.exec(statement))
        database.exec(`PRAGMA user_version = ${index + 1}`)
      })
  }

  const all = <T = Row>(sql: string, ...params: Array<string | number | null>) =>
    database.prepare(sql).all(...params).map(row => ({ ...row })) as T[]

  function lastSequence(spaceId?: string): number {
    const maximums = syncTableNames.map(table => `SELECT MAX(seq) AS seq FROM ${table} ${spaceId ? 'WHERE space_id = ?' : ''}`).join(' UNION ALL ')
    const params = spaceId ? syncTableNames.map(() => spaceId) : []
    return (database.prepare(`SELECT COALESCE(MAX(seq), 0) AS seq FROM (${maximums})`).get(...params) as Row).seq as number
  }

  const listSpaces = () => all<RemoteSpace>('SELECT id, name, color, icon FROM spaces ORDER BY created_at, name')

  /** Ignora gli spazi eliminati nel frattempo. */
  function grant(deviceId: string, spaceIds: string[]) {
    for (const spaceId of new Set(spaceIds))
      database.prepare('INSERT INTO device_spaces SELECT ?, id FROM spaces WHERE id = ?').run(deviceId, spaceId)
  }

  function insertSpace({ name, color, icon }: SpaceInput, id: string = randomUUID()): RemoteSpace {
    database.prepare('INSERT INTO spaces (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)').run(id, name, color, icon, now())
    return { id, name, color, icon }
  }

  /** Da usare in una transazione. Le modifiche più vecchie di quelle già presenti vengono ignorate. */
  function write(spaceId: string, changes: SyncChange[]) {
    const start = lastSequence()
    let seq = start

    for (const change of changes) {
      const { table, id, createdAt, updatedAt, deletedAt, values } = change
      const current = database.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as Row | undefined

      // Conoscere l'ID di un record non basta per modificarlo da un altro spazio
      if (current && current.space_id !== spaceId)
        throw new TypeError('The record belongs to another space')

      if (current && !isNewer(change, changeFromRow(table, current)))
        continue

      const columns = ['id', 'space_id', 'created_at', 'updated_at', 'deleted_at', 'seq', ...Object.keys(syncTables[table])]
      const params = [id, spaceId, createdAt, updatedAt, deletedAt, ++seq, ...Object.values(values)]

      database.prepare(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
         ON CONFLICT(id) DO UPDATE SET ${columns.slice(1).map(column => `${column} = excluded.${column}`).join(', ')}`
      ).run(...params)
    }

    // Un riferimento a un altro spazio ne rivelerebbe il contenuto
    for (const { table, column, target } of syncReferences) {
      const foreign = database.prepare(
        `SELECT 1 FROM ${table} JOIN ${target} ON ${target}.id = ${table}.${column}
         WHERE ${table}.space_id = ? AND ${table}.seq > ? AND ${target}.space_id <> ? LIMIT 1`
      ).get(spaceId, start, spaceId)

      if (foreign)
        throw new TypeError(`${table}.${column} belongs to another space`)
    }
  }

  const readRows = (spaceId: string) => Object.fromEntries(syncTableNames.map(table =>
    [table, all(`SELECT ${rowColumns(table)} FROM ${table} WHERE space_id = ? ORDER BY created_at, id`, spaceId)])) as SpaceRows

  const readChanges = (spaceId: string) => {
    const rows = readRows(spaceId)
    return syncTableNames.flatMap(table => rows[table].map(row => changeFromRow(table, row)))
  }

  return {
    /** Salva le modifiche più recenti di quelle già presenti. Rinviare le stesse non ha effetti. */
    push(spaceId: string, changes: SyncChange[], cursor = 0): PushResponse {
      return transaction(() => {
        if (cursor > lastSequence(spaceId))
          return { reset: true }

        write(spaceId, changes)
        return { reset: false }
      })
    },

    /** Modifiche dello spazio successive al cursore, in ordine di arrivo. */
    pull(spaceId: string, cursor: number, limit = SYNC_PAGE_SIZE): PullResponse {
      const last = lastSequence(spaceId)

      if (cursor > last)
        return { changes: [], cursor, hasMore: false, reset: true }

      const page = syncTableNames
        .flatMap(table => all(`SELECT * FROM ${table} WHERE space_id = ? AND seq > ? ORDER BY seq LIMIT ?`, spaceId, cursor, limit)
          .map(row => ({ seq: row.seq as number, change: changeFromRow(table, row) })))
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)

      const next = page.at(-1)?.seq ?? last

      return { changes: page.map(({ change }) => change), cursor: next, hasMore: next < last, reset: false }
    },

    /**
     * Unisce un backup, o il file della vecchia app, ai dati presenti: i dispositivi lo riceveranno alla prossima sincronizzazione.
     * @param options.dryRun Calcola solo il riepilogo
     */
    import(content: string, { dryRun, targets }: { dryRun: boolean, targets?: string[] }): ImportSummary {
      const backup = parseBackup(content)

      return transaction(() => {
        const spaces = listSpaces()
        const { newSpaces, writes, summary } = planImport(backup, {
          spaces: spaces.map(({ id, name }) => ({ id, name, isRemote: true })),
          records: new Map(spaces.map(({ id }) => [id, readChanges(id)])),
          defaultSpaceId: spaces[0]?.id ?? null,
          targets
        })

        if (!dryRun) {
          newSpaces.forEach(({ id, ...space }) => insertSpace({ ...space, name: space.name.trim() || 'Personale' }, id))
          writes.forEach(({ spaceId, changes }) => write(spaceId, changes))
        }

        return summary
      })
    },

    spaces: listSpaces,

    /** Spazi con il numero di spese, per la pagina di amministrazione. */
    spaceSummaries: () => all<RemoteSpace & { expenses: number }>(
      `SELECT id, name, color, icon, (SELECT COUNT(*) FROM expenses WHERE space_id = spaces.id AND deleted_at IS NULL) AS expenses
       FROM spaces ORDER BY created_at, name`
    ),

    createSpace: (input: SpaceInput): RemoteSpace => insertSpace(input),

    updateSpace(id: string, { name, color, icon }: SpaceInput): boolean {
      return Number(database.prepare('UPDATE spaces SET name = ?, color = ?, icon = ? WHERE id = ?').run(name, color, icon, id).changes) > 0
    },

    /** Elimina lo spazio con tutti i suoi dati. I dispositivi cancelleranno la loro copia alla prossima sincronizzazione. */
    deleteSpace(id: string): void {
      transaction(() => {
        for (const table of [...syncTableNames].reverse())
          database.prepare(`DELETE FROM ${table} WHERE space_id = ?`).run(id)

        database.prepare('INSERT OR IGNORE INTO removed_access SELECT device_id, space_id FROM device_spaces WHERE space_id = ?').run(id)
        database.prepare('DELETE FROM device_spaces WHERE space_id = ?').run(id)
        database.prepare('DELETE FROM spaces WHERE id = ?').run(id)
      })
    },

    /** @returns Null se lo spazio non esiste */
    exportSpace(id: string): string | null {
      return transaction(() => {
        const space = listSpaces().find(item => item.id === id)
        return space ? createBackup([{ space, rows: readRows(id) }], new Date(now())) : null
      })
    },

    /** Crea un codice monouso per gli spazi indicati, che sostituisce quello precedente. */
    createPairingCode(spaceIds: string[]): { code: string, expiresAt: number } {
      const code = Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
      const expiresAt = now() + PAIRING_DURATION

      transaction(() => {
        database.exec('DELETE FROM pairing_codes')
        database.prepare('INSERT INTO pairing_codes (code_hash, expires_at, space_ids) VALUES (?, ?, ?)').run(hash(code), expiresAt, JSON.stringify(spaceIds))
      })

      return { code, expiresAt }
    },

    /** @returns Null se il codice è sbagliato, scaduto o già usato */
    pair(code: string, name: string): PairResponse | null {
      return transaction(() => {
        const row = database.prepare('DELETE FROM pairing_codes WHERE code_hash = ? AND expires_at > ? RETURNING space_ids').get(hash(code), now())

        if (!row)
          return null

        const token = randomBytes(32).toString('base64url')
        const deviceId = randomUUID()
        database.prepare('INSERT INTO devices (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)').run(deviceId, name, hash(token), now())
        grant(deviceId, JSON.parse(row.space_ids as string) as string[])

        return { token, deviceId }
      })
    },

    authenticate(token: string): Device | null {
      const row = database.prepare(
        `UPDATE devices SET last_seen_at = ? WHERE token_hash = ?
         RETURNING id, name, created_at AS createdAt, last_seen_at AS lastSeenAt`
      ).get(now(), hash(token))

      return row ? { ...row } as unknown as Device : null
    },

    devices(): DeviceAccess[] {
      const access = all<{ device_id: string, space_id: string }>('SELECT * FROM device_spaces')

      return all<Device>('SELECT id, name, created_at AS createdAt, last_seen_at AS lastSeenAt FROM devices ORDER BY created_at')
        .map(device => ({ ...device, spaces: access.filter(row => row.device_id === device.id).map(row => row.space_id) }))
    },

    /** Spazi concessi a un dispositivo, e quelli che non lo sono più. */
    deviceSpaces: (deviceId: string): SpacesResponse => ({
      spaces: all<RemoteSpace>(
        `SELECT id, name, color, icon FROM spaces JOIN device_spaces ON space_id = id
         WHERE device_id = ? ORDER BY created_at, name`, deviceId
      ),
      removed: all<{ space_id: string }>('SELECT space_id FROM removed_access WHERE device_id = ?', deviceId).map(row => row.space_id)
    }),

    canAccess: (deviceId: string, spaceId: string): boolean =>
      database.prepare('SELECT 1 FROM device_spaces WHERE device_id = ? AND space_id = ?').get(deviceId, spaceId) !== undefined,

    /** Sostituisce gli accessi del dispositivo. */
    setAccess(deviceId: string, spaceIds: string[]): boolean {
      return transaction(() => {
        if (!database.prepare('SELECT 1 FROM devices WHERE id = ?').get(deviceId))
          return false

        database.prepare('INSERT OR IGNORE INTO removed_access SELECT device_id, space_id FROM device_spaces WHERE device_id = ?').run(deviceId)
        database.prepare('DELETE FROM device_spaces WHERE device_id = ?').run(deviceId)
        grant(deviceId, spaceIds)
        database.prepare('DELETE FROM removed_access WHERE device_id = ?1 AND space_id IN (SELECT space_id FROM device_spaces WHERE device_id = ?1)').run(deviceId)
        return true
      })
    },

    /** Da questo momento il token del dispositivo non è più valido. */
    revoke(deviceId: string): void {
      // Gli accessi vengono eliminati insieme al dispositivo
      database.prepare('DELETE FROM devices WHERE id = ?').run(deviceId)
    },

    /** @returns Null al primo avvio, o dopo il recupero delle credenziali */
    admin(): AdminCredentials | null {
      const row = database.prepare('SELECT * FROM admin').get() as Row | undefined

      return row
        ? { username: row.username as string, passwordHash: row.password_hash as string, mustChange: row.must_change === 1 }
        : null
    },

    setAdmin({ username, passwordHash, mustChange }: AdminCredentials): void {
      database.prepare('INSERT OR REPLACE INTO admin (id, username, password_hash, must_change) VALUES (1, ?, ?, ?)').run(username, passwordHash, Number(mustChange))
    }
  }
}

export type ServerStore = ReturnType<typeof createServerStore>
