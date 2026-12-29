import { rowColumns, type SpaceRows } from '#shared/utils/backup'
import { createId } from '#shared/utils/create-id'
import { recordKey } from '#shared/utils/relocate'
import { changeFromRow, syncTableNames, syncTables, type SyncChange, type SyncTable } from '#shared/utils/sync'
import type { SqlExecutor, SqlRow } from './database'

const rowOrder: Record<SyncTable, string> = {
  categories: 'position, id',
  expenses: 'date, created_at, id',
  planned_expenses: 'due_date, id'
}

/** Righe sincronizzate di uno spazio, comprese quelle eliminate. */
export async function readRows(sql: SqlExecutor, spaceId: string): Promise<SpaceRows> {
  const rows = {} as SpaceRows

  for (const table of syncTableNames) {
    rows[table] = await sql.query<SqlRow>(`SELECT ${rowColumns(table)} FROM ${table} WHERE space_id = ? ORDER BY ${rowOrder[table]}`, [spaceId])
  }

  return rows
}

export async function readChanges(sql: SqlExecutor, spaceId: string): Promise<SyncChange[]> {
  const rows = await readRows(sql, spaceId)
  return syncTableNames.flatMap(table => rows[table].map(row => changeFromRow(table, row)))
}

/**
 * Scrive i record così come sono, date di modifica comprese.
 * @param options.isShared Vero se arrivano dal server: altrimenti restano da inviare
 */
export async function writeChanges(
  tx: SqlExecutor,
  changes: SyncChange[],
  { spaceId, existing, isShared }: { spaceId: string, existing: { has: (key: string) => boolean }, isShared: boolean }
): Promise<void> {
  // L'ordine delle tabelle garantisce che i record a cui si fa riferimento vengano prima
  for (const table of syncTableNames) {
    const columns = ['space_id', 'created_at', 'updated_at', 'deleted_at', 'synced_version', ...Object.keys(syncTables[table])]

    for (const { id, createdAt, updatedAt, deletedAt, values } of changes.filter(change => change.table === table)) {
      const params = [spaceId, createdAt, updatedAt, deletedAt, isShared ? updatedAt : null, ...Object.values(values), id]

      // Niente "ON CONFLICT DO UPDATE": manca nella versione di SQLite di Android 8-10
      if (existing.has(recordKey(table, id)))
        await tx.run(`UPDATE ${table} SET ${columns.map(column => `${column} = ?`).join(', ')} WHERE id = ?`, params)
      else
        await tx.run(`INSERT INTO ${table} (${columns.join(', ')}, id) VALUES (${params.map(() => '?').join(', ')})`, params)
    }
  }
}

/** Cancella davvero lo spazio e i suoi dati da questo dispositivo. */
export async function deleteSpace(tx: SqlExecutor, spaceId: string): Promise<void> {
  for (const table of [...syncTableNames].reverse())
    await tx.run(`DELETE FROM ${table} WHERE space_id = ?`, [spaceId])

  await tx.run('DELETE FROM spaces WHERE id = ?', [spaceId])
}

/** Toglie gli spazi locali mai usati, quando ce ne sono altri. Ne resta sempre almeno uno. */
export async function tidySpaces(tx: SqlExecutor): Promise<void> {
  const used = syncTableNames.map(table => `SELECT space_id FROM ${table} WHERE space_id IS NOT NULL`).join(' UNION ')
  const empty = await tx.query<{ id: string }>(`SELECT id FROM spaces WHERE is_remote = 0 AND id NOT IN (${used})`)
  const [row] = await tx.query<{ count: number }>('SELECT COUNT(*) AS count FROM spaces')
  let count = row!.count

  for (const { id } of empty) {
    if (count <= 1)
      break

    await deleteSpace(tx, id)
    count--
  }

  if (count === 0)
    await tx.run('INSERT INTO spaces (id, name, color, icon) VALUES (?, ?, ?, ?)', [createId(), '', 'teal', 'user'])
}
