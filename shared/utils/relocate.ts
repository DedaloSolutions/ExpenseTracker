import { scopedId } from './scoped-id'
import { syncReferences, syncTableNames, type SyncChange, type SyncTable } from './sync'

export interface Destination {
  spaceId: string
  /** Se possibile lascia gli ID originali: vale per gli spazi solo locali e per quello da cui viene il file */
  keepIds: boolean
  /** Record già presenti nello spazio di arrivo, compresi quelli eliminati */
  existing: SyncChange[]
  /** L'ID è già usato in un altro spazio */
  isTaken: (key: string) => boolean
}

export interface Relocation {
  changes: SyncChange[]
  /** Nuovo ID di ogni record, per chiave */
  ids: Map<string, string>
}

export const recordKey = (table: SyncTable, id: string) => `${table}:${id}`

const normalize = (name: unknown) => String(name).trim().toLowerCase()

/** Prepara i record per un altro spazio, aggiornando i loro ID e i riferimenti tra loro. */
export function relocate(changes: SyncChange[], { spaceId, keepIds, existing, isTaken }: Destination): Relocation {
  const present = new Set(existing.map(({ table, id }) => recordKey(table, id)))
  const names = new Map(existing
    .filter(({ table, deletedAt }) => table === 'categories' && deletedAt === null)
    .map(({ table, id, values }) => [recordKey(table, normalize(values.name)), id]))
  const ids = new Map<string, string>()

  function newId(table: SyncTable, id: string): string {
    const known = ids.get(recordKey(table, id))

    if (known)
      return known

    const scoped = scopedId(spaceId, id)
    const isPresent = present.has(recordKey(table, id))
      || (!present.has(recordKey(table, scoped)) && keepIds && !isTaken(recordKey(table, id)))

    return isPresent ? id : scoped
  }

  const relocated: SyncChange[] = []

  for (const table of syncTableNames) {
    for (const change of changes.filter(item => item.table === table)) {
      const id = newId(table, change.id)
      // Le categorie con lo stesso nome vengono unite invece che duplicate
      const sameName = table === 'categories' && change.deletedAt === null && !present.has(recordKey(table, id))
        ? names.get(recordKey(table, normalize(change.values.name)))
        : undefined

      ids.set(recordKey(table, change.id), sameName ?? id)

      if (sameName)
        continue

      const values = { ...change.values }

      for (const { column, target } of syncReferences.filter(reference => reference.table === table))
        if (values[column] !== null)
          values[column] = newId(target, values[column] as string)

      relocated.push({ ...change, id, values })
    }
  }

  return { changes: relocated, ids }
}
