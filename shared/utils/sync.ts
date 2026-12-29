import { isIsoDate } from './date'
import { MAX_REPEAT_MONTHS } from './planned'

/** Da aumentare quando dispositivo e server non sono più compatibili tra loro. */
export const SYNC_PROTOCOL = 5

/** Numero massimo di modifiche per richiesta. */
export const SYNC_PAGE_SIZE = 500

type Value = string | number | null

const isText = (max: number) => (value: unknown) => typeof value === 'string' && value.length <= max
const isInteger = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0
const isColor = (value: unknown) => typeof value === 'string' && /^[a-z]{1,30}$/.test(value)
const isIcon = (value: unknown) => typeof value === 'string' && /^[a-z0-9-]{1,60}$/.test(value)
const isName = (value: unknown) => isText(200)(value) && (value as string).trim().length > 0
const isDate = (value: unknown) => typeof value === 'string' && isIsoDate(value)

export const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)

/**
 * Colonne sincronizzate, con il relativo controllo. Ogni tabella viene dopo quelle a cui fa riferimento.
 * Il luogo di una spesa non c'è di proposito: le posizioni restano sul dispositivo.
 */
export const syncTables = {
  categories: { name: isName, color: isColor, icon: isIcon, position: isInteger },
  expenses: {
    date: isDate,
    amount_cents: isInteger,
    note: isText(10_000),
    category_id: isId,
    generation: isInteger
  },
  planned_expenses: {
    name: isName,
    amount_cents: isInteger,
    category_id: isId,
    due_date: isDate,
    due_day: value => isInteger(value) && value as number >= 1 && value as number <= 31,
    repeat_months: value => isInteger(value) && value as number <= MAX_REPEAT_MONTHS,
    saving_from: isDate
  }
} satisfies Record<string, Record<string, (value: unknown) => boolean>>

export type SyncTable = keyof typeof syncTables
export const syncTableNames = Object.keys(syncTables) as SyncTable[]

/** Colonne che indicano un altro record dello stesso spazio. */
export const syncReferences: Array<{ table: SyncTable, column: string, target: SyncTable }> = [
  { table: 'expenses', column: 'category_id', target: 'categories' },
  { table: 'planned_expenses', column: 'category_id', target: 'categories' }
]

export interface SyncChange {
  table: SyncTable
  id: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  values: Record<string, Value>
}

/** Spazio a cui il dispositivo può accedere. */
export interface RemoteSpace {
  id: string
  name: string
  color: string
  icon: string
}

export interface SpacesResponse {
  spaces: RemoteSpace[]
  /**
   * Spazi a cui l'accesso è stato tolto di proposito. Uno spazio assente da entrambi gli elenchi non va cancellato:
   * il server potrebbe essere tornato a un backup in cui non esisteva ancora.
   */
  removed: string[]
}

export interface PushResponse {
  /** Il server non riconosce il cursore, ad esempio dopo il ripristino di un backup: si riparte da zero. */
  reset: boolean
}

export interface PullResponse extends PushResponse {
  changes: SyncChange[]
  cursor: number
  hasMore: boolean
}

export interface TimeResponse {
  now: number
  protocol: number
}

export interface PairResponse {
  token: string
  deviceId: string
}

export function changeFromRow(table: SyncTable, row: Record<string, Value>): SyncChange {
  return {
    table,
    id: row.id as string,
    createdAt: row.created_at as number,
    updatedAt: row.updated_at as number,
    deletedAt: row.deleted_at as number | null,
    values: Object.fromEntries(Object.keys(syncTables[table]).map(column => [column, row[column] ?? null]))
  }
}

type Version = Pick<SyncChange, 'updatedAt'> & { values: Record<string, Value> }

/**
 * Tra due versioni vince la più recente. Spostare una spesa però ne aumenta la generazione,
 * che ha la precedenza: altrimenti una modifica offline la farebbe ricomparire, e sarebbe contata due volte.
 */
export function isNewer(change: Version, current: Version): boolean {
  const generation = Number(change.values.generation ?? 0) - Number(current.values.generation ?? 0)
  return generation > 0 || (generation === 0 && change.updatedAt > current.updatedAt)
}

/** Controlla una modifica ricevuta dalla rete e ne conserva solo i campi noti. */
export function parseChange(input: unknown): SyncChange {
  const change = input as SyncChange

  if (typeof change !== 'object' || change === null || !Object.hasOwn(syncTables, change.table))
    throw new TypeError('Unknown table')

  if (!isId(change.id) || !isInteger(change.createdAt) || !isInteger(change.updatedAt)
    || !(change.deletedAt === null || isInteger(change.deletedAt)))
    throw new TypeError(`Invalid metadata in ${change.table}`)

  const { table, id, createdAt, updatedAt, deletedAt } = change
  const values: SyncChange['values'] = {}

  for (const [column, isValid] of Object.entries(syncTables[table])) {
    const value = change.values?.[column]

    if (!isValid(value))
      throw new TypeError(`Invalid ${table}.${column}`)

    values[column] = value as Value
  }

  return { table, id, createdAt, updatedAt, deletedAt, values }
}
