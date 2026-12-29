import { createBackup, parseBackup, planImport, type ImportPlan, type ImportSummary } from '#shared/utils/backup'
import { recordKey } from '#shared/utils/relocate'
import type { SyncChange } from '#shared/utils/sync'
import { readChanges, readRows, tidySpaces, writeChanges } from '../changes'
import type { Database, SqlExecutor } from '../database'

export interface ImportOptions {
  /** Spazio aperto, proposto per i file che non ne indicano uno conosciuto */
  spaceId?: string
  /** Destinazione di ogni spazio del file */
  targets?: string[]
}

interface SpaceRow {
  id: string
  name: string
  color: string
  icon: string
  is_remote: number
}

export function createBackupRepository(database: Database) {
  const listSpaces = (tx: SqlExecutor) =>
    tx.query<SpaceRow>('SELECT id, name, color, icon, is_remote FROM spaces WHERE is_revoked = 0 ORDER BY position, name')

  async function plan(tx: SqlExecutor, content: string, { spaceId, targets }: ImportOptions): Promise<{ plan: ImportPlan, records: Map<string, SyncChange[]> }> {
    const backup = parseBackup(content)
    const spaces = await listSpaces(tx)
    const records = new Map<string, SyncChange[]>()

    for (const { id } of await tx.query<{ id: string }>('SELECT id FROM spaces'))
      records.set(id, await readChanges(tx, id))

    return {
      records,
      plan: planImport(backup, {
        spaces: spaces.map(({ id, name, is_remote: isRemote }) => ({ id, name, isRemote: isRemote === 1 })),
        records,
        defaultSpaceId: spaces.some(({ id }) => id === spaceId) ? spaceId! : spaces[0]?.id ?? null,
        targets
      })
    }
  }

  return {
    /** @param spaceId Se assente comprende tutti gli spazi */
    export: (spaceId?: string): Promise<string> =>
      database.transaction(async (tx) => {
        const spaces = await tx.query<SpaceRow>('SELECT * FROM spaces ORDER BY position, name')
        const contents = []

        for (const space of spaces.filter(({ id }) => !spaceId || id === spaceId))
          contents.push({ space, rows: await readRows(tx, space.id) })

        return createBackup(contents, new Date())
      }),

    /** Mostra che cosa farebbe l'import, senza scrivere nulla. */
    preview: async (content: string, options: ImportOptions = {}): Promise<ImportSummary> =>
      (await database.transaction(tx => plan(tx, content, options))).plan.summary,

    /** Unisce il file ai dati presenti: tra due versioni dello stesso record resta la più recente. */
    import: (content: string, options: ImportOptions = {}): Promise<ImportSummary> =>
      database.transaction(async (tx) => {
        const { plan: { newSpaces, writes, summary }, records } = await plan(tx, content, options)

        for (const { id, name, color, icon } of newSpaces)
          await tx.run('INSERT INTO spaces (id, name, color, icon) VALUES (?, ?, ?, ?)', [id, name, color, icon])

        const existing = new Set([...records.values()].flat().map(({ table, id }) => recordKey(table, id)))

        for (const { spaceId, changes } of writes) {
          await writeChanges(tx, changes, { spaceId, existing, isShared: false })
          changes.forEach(({ table, id }) => existing.add(recordKey(table, id)))
        }

        await tidySpaces(tx)
        return summary
      })
  }
}
