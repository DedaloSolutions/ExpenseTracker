import { recordKey } from '#shared/utils/relocate'
import { SYNC_PAGE_SIZE, SYNC_PROTOCOL, changeFromRow, isNewer, parseChange, syncTableNames, type PullResponse, type PushResponse, type SpacesResponse, type SyncChange, type TimeResponse } from '#shared/utils/sync'
import { deleteSpace, tidySpaces, writeChanges } from '../database/changes'
import type { Database, SqlExecutor } from '../database/database'
import { SyncError } from './errors'
import type { Clock } from './clock'

export interface SyncTransport {
  time(): Promise<TimeResponse>
  /** Spazi a cui questo dispositivo può accedere ora */
  spaces(): Promise<SpacesResponse>
  push(spaceId: string, changes: SyncChange[], cursor: number): Promise<PushResponse>
  pull(spaceId: string, cursor: number): Promise<PullResponse>
}

type Row = Record<string, string | number | null>

const PENDING = '(synced_version IS NULL OR synced_version <> updated_at)'
/** Gli spazi solo locali, o non più accessibili, non hanno nulla da inviare. */
const REMOTE = 'space_id IN (SELECT id FROM spaces WHERE is_remote = 1 AND is_revoked = 0)'
const CLOCK_TOLERANCE = 30_000

export const OFFSET_KEY = 'sync.clockOffset'

const count = async (sql: SqlExecutor, condition: string, params: string[] = []) => {
  const [row] = await sql.query<{ count: number }>(
    `SELECT ${syncTableNames.map(table => `(SELECT COUNT(*) FROM ${table} WHERE ${PENDING} AND ${condition})`).join(' + ')} AS count`,
    syncTableNames.flatMap(() => params)
  )
  return row!.count
}

export const countPending = (database: Database): Promise<number> => count(database, REMOTE)

/** Fa ripartire da zero la sincronizzazione di uno spazio, senza toccare i dati. */
async function resetSpace(tx: SqlExecutor, spaceId: string) {
  for (const table of syncTableNames)
    await tx.run(`UPDATE ${table} SET synced_version = NULL WHERE space_id = ?`, [spaceId])

  await tx.run('UPDATE spaces SET cursor = 0 WHERE id = ?', [spaceId])
}

/** Scollega tutti gli spazi dal server: i dati restano su questo dispositivo. */
export const detachSpaces = (database: Database): Promise<void> =>
  database.run('UPDATE spaces SET is_remote = 0, is_revoked = 0')

/**
 * Se l'orologio del dispositivo è sbagliato, una sua modifica vincerebbe (o perderebbe) sempre.
 * Misura lo scarto dal server e corregge anche le modifiche non ancora inviate.
 */
async function alignClock(database: Database, transport: SyncTransport, clock: Clock) {
  const before = clock.deviceNow()
  const { now, protocol } = await transport.time()

  if (protocol !== SYNC_PROTOCOL)
    throw new SyncError('incompatible')

  const offset = Math.round(now - (before + clock.deviceNow()) / 2)
  const delta = offset - clock.offset

  if (Math.abs(delta) <= CLOCK_TOLERANCE)
    return

  await database.transaction(async (tx) => {
    // Una modifica resta comunque più recente della versione da cui è partita
    for (const table of syncTableNames)
      await tx.run(
        `UPDATE ${table} SET updated_at = MAX(updated_at + ?, COALESCE(synced_version, 0) + 1) WHERE ${PENDING}`,
        [delta]
      )

    await tx.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [OFFSET_KEY, JSON.stringify(offset)])
  })

  clock.setOffset(offset)
}

/** Allinea gli spazi di questo dispositivo a quelli concessi dal server. */
async function reconcileSpaces(database: Database, { spaces: remote, removed }: SpacesResponse): Promise<void> {
  const local = await database.query<Row>('SELECT * FROM spaces')
  const isSame = local.filter(space => space.is_remote === 1 && space.is_revoked === 0).length === remote.length
    && !local.some(({ id, is_remote: isRemote }) => isRemote === 1 && removed.includes(id as string))
    && remote.every((space, position) => local.some(item => item.id === space.id && item.is_remote === 1 && item.is_revoked === 0
      && item.name === space.name && item.color === space.color && item.icon === space.icon && item.position === position + 1))

  // Senza novità non scrive nulla, quindi l'app non rilegge i dati
  if (isSame)
    return

  await database.transaction(async (tx) => {
    const known = new Map((await tx.query<Row>('SELECT * FROM spaces')).map(space => [space.id as string, space]))

    for (const [index, { id, name, color, icon }] of remote.entries()) {
      // Prima gli spazi solo locali, poi quelli del server nel suo ordine
      const values = [name, color, icon, index + 1, id]

      if (known.has(id))
        await tx.run('UPDATE spaces SET name = ?, color = ?, icon = ?, position = ?, is_remote = 1, is_revoked = 0 WHERE id = ?', values)
      else
        await tx.run('INSERT INTO spaces (name, color, icon, position, id, is_remote) VALUES (?, ?, ?, ?, ?, 1)', values)

      // Lo spazio era stato scollegato: ci si scambia tutto da capo
      if (known.get(id)?.is_remote === 0)
        await resetSpace(tx, id)

      known.delete(id)
    }

    for (const [id, space] of known) {
      if (space.is_remote !== 1)
        continue

      // Ciò che forse esiste solo qui non si cancella da solo: decide l'utente
      if (removed.includes(id) && await count(tx, 'space_id = ?', [id]) === 0)
        await deleteSpace(tx, id)
      else
        await tx.run('UPDATE spaces SET is_revoked = 1 WHERE id = ?', [id])
    }

    await tidySpaces(tx)
  })
}

async function readCursor(database: Database, spaceId: string): Promise<number> {
  const [space] = await database.query<{ cursor: number }>('SELECT cursor FROM spaces WHERE id = ?', [spaceId])
  return space?.cursor ?? 0
}

async function push(database: Database, transport: SyncTransport, spaceId: string): Promise<{ reset: boolean }> {
  const cursor = await readCursor(database, spaceId)

  // In una sola transazione, così non può esserci una spesa senza la sua nuova categoria
  const pending = await database.transaction(async (tx) => {
    const changes: SyncChange[] = []

    for (const table of syncTableNames)
      changes.push(...(await tx.query<Row>(`SELECT * FROM ${table} WHERE space_id = ? AND ${PENDING}`, [spaceId])).map(row => changeFromRow(table, row)))

    return changes
  })

  for (let start = 0; start < pending.length; start += SYNC_PAGE_SIZE) {
    const batch = pending.slice(start, start + SYNC_PAGE_SIZE)

    if ((await transport.push(spaceId, batch, cursor)).reset)
      return { reset: true }

    await database.transaction(async (tx) => {
      // Se nel frattempo il record è cambiato di nuovo, resta in attesa
      for (const { table, id, updatedAt } of batch)
        await tx.run(`UPDATE ${table} SET synced_version = ? WHERE id = ? AND updated_at = ?`, [updatedAt, id, updatedAt])
    })
  }

  return { reset: false }
}

async function apply(tx: SqlExecutor, spaceId: string, changes: SyncChange[]) {
  const local = new Map<string, Row>()

  for (const table of syncTableNames)
    for (const row of await tx.query<Row>(`SELECT * FROM ${table} WHERE space_id = ?`, [spaceId]))
      local.set(recordKey(table, row.id as string), row)

  const accepted = changes.filter((change) => {
    const current = local.get(recordKey(change.table, change.id))
    // Una modifica locale più recente, non ancora inviata, ha la precedenza
    return !(current && current.synced_version !== current.updated_at && isNewer(changeFromRow(change.table, current), change))
  })

  await writeChanges(tx, accepted, { spaceId, existing: local, isShared: true })
}

async function pull(database: Database, transport: SyncTransport, spaceId: string): Promise<{ reset: boolean }> {
  const start = await readCursor(database, spaceId)
  const received = new Map<string, SyncChange>()
  let cursor = start
  let hasMore = true

  // Prima scarico tutto, poi salvo in un colpo solo: un'interruzione non lascia dati a metà
  while (hasMore) {
    const page = await transport.pull(spaceId, cursor)

    if (page.reset)
      return { reset: true }

    if (page.hasMore && page.cursor <= cursor)
      throw new SyncError('server')

    for (const change of page.changes.map(parseChange))
      received.set(recordKey(change.table, change.id), change)

    ;({ cursor, hasMore } = page)
  }

  if (cursor !== start)
    await database.transaction(async (tx) => {
      await apply(tx, spaceId, [...received.values()])
      await tx.run('UPDATE spaces SET cursor = ? WHERE id = ?', [cursor, spaceId])
    })

  return { reset: false }
}

async function synchronizeSpace(database: Database, transport: SyncTransport, spaceId: string) {
  const exchange = async () =>
    (await push(database, transport, spaceId)).reset || (await pull(database, transport, spaceId)).reset

  if (await exchange()) {
    // Il server ha meno dati di quelli che conosciamo: gli rimandiamo tutto
    await database.transaction(tx => resetSpace(tx, spaceId))

    if (await exchange())
      throw new SyncError('server')
  }
}

/**
 * Invia le modifiche in sospeso e riceve quelle degli altri dispositivi, uno spazio alla volta.
 * Ogni passaggio si può ripetere senza creare doppioni, quindi un'interruzione non fa danni.
 */
export async function synchronize(database: Database, transport: SyncTransport, clock: Clock): Promise<void> {
  await alignClock(database, transport, clock)

  const access = await transport.spaces()
  await reconcileSpaces(database, access)

  for (const { id } of access.spaces) {
    try {
      await synchronizeSpace(database, transport, id)
    } catch (error) {
      if (!(error instanceof SyncError && error.kind === 'forbidden'))
        throw error

      // L'accesso è stato tolto proprio adesso
      await reconcileSpaces(database, await transport.spaces())
    }
  }
}
