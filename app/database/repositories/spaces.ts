import type { Space } from '#shared/types/entities'
import { planImport } from '#shared/utils/backup'
import { recordKey } from '#shared/utils/relocate'
import { syncTableNames } from '#shared/utils/sync'
import { deleteSpace, readChanges, tidySpaces, writeChanges } from '../changes'
import type { Database, SqlRow } from '../database'

const toSpace = (row: SqlRow): Space => ({
  id: row.id as string,
  name: row.name as string,
  color: row.color as string,
  icon: row.icon as string,
  isRemote: row.is_remote === 1,
  isRevoked: row.is_revoked === 1
})

export function createSpaceRepository(database: Database) {
  return {
    async list(): Promise<Space[]> {
      return (await database.query('SELECT * FROM spaces ORDER BY position, name, id')).map(toSpace)
    },

    /**
     * Unisce uno spazio di questo dispositivo a uno del server, poi elimina il primo.
     * Le categorie con lo stesso nome non vengono duplicate.
     */
    merge: (sourceId: string, targetId: string): Promise<void> =>
      database.transaction(async (tx) => {
        const spaces = (await tx.query('SELECT * FROM spaces')).map(toSpace)
        const source = spaces.find(({ id }) => id === sourceId)
        const target = spaces.find(({ id }) => id === targetId)

        if (!source || source.isRemote || !target || target.isRevoked || source === target)
          throw new Error('Spaces cannot be merged')

        const existing = await readChanges(tx, targetId)
        const { writes: [write] } = planImport(
          {
            isLegacy: false,
            sources: [{ space: null, changes: await readChanges(tx, sourceId) }],
            notes: { withoutAmount: 0, rounded: 0, withoutCategory: 0 }
          },
          { spaces: [target], records: new Map([[targetId, existing]]), defaultSpaceId: targetId, targets: [targetId] }
        )
        const keys = new Set(existing.map(({ table, id }) => recordKey(table, id)))
        await writeChanges(tx, write!.changes, { spaceId: targetId, existing: keys, isShared: false })

        // I luoghi sono solo locali, quindi il collegamento non viaggia con gli altri dati
        for (const { id, place } of await tx.query<{ id: string, place: string }>(
          'SELECT id, place_id AS place FROM expenses WHERE space_id = ? AND place_id IS NOT NULL', [sourceId]
        ))
          await tx.run('UPDATE expenses SET place_id = ? WHERE id = ?', [place, write!.ids.get(recordKey('expenses', id))!])

        await deleteSpace(tx, sourceId)
      }),

    /** Quante spese non eliminate contiene. */
    async countExpenses(id: string): Promise<number> {
      const [row] = await database.query<{ count: number }>('SELECT COUNT(*) AS count FROM expenses WHERE space_id = ? AND deleted_at IS NULL', [id])
      return row!.count
    },

    /** Spazi di questo dispositivo che contengono qualcosa: si possono unire a uno del server. */
    async listMergeable(): Promise<Space[]> {
      const used = syncTableNames.map(table => `SELECT space_id FROM ${table}`).join(' UNION ')
      return (await database.query(`SELECT * FROM spaces WHERE is_remote = 0 AND id IN (${used}) ORDER BY position, name`)).map(toSpace)
    },

    /** Rinuncia alle modifiche mai inviate di uno spazio a cui il server ha tolto l'accesso. */
    discard: (id: string): Promise<void> =>
      database.transaction(async (tx) => {
        const [space] = await tx.query('SELECT * FROM spaces WHERE id = ?', [id])

        if (space?.is_revoked !== 1)
          throw new Error('Only a revoked space can be discarded')

        await deleteSpace(tx, id)
        await tidySpaces(tx)
      })
  }
}
