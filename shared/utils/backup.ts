import { BackupError, type BackupNotes } from './backup-error'
import { createId } from './create-id'
import { toIsoDate } from './date'
import { isLegacyExpenseId, parseLegacyDump } from './legacy-dump'
import { recordKey, relocate } from './relocate'
import { scopedId } from './scoped-id'
import { changeFromRow, isId, isNewer, parseChange, syncReferences, syncTableNames, syncTables, type SyncChange, type SyncTable } from './sync'

/** Da aumentare quando cambia il formato del file. */
export const BACKUP_VERSION = 4

const FORMAT = 'expensetracker'

type Row = Record<string, string | number | null>
export type SpaceRows = Record<SyncTable, Row[]>

export interface BackupSpace {
  id: string
  name: string
  color: string
  icon: string
}

/** Uno degli spazi contenuti nel file. */
export interface BackupSource {
  /** Null nei file precedenti agli spazi */
  space: BackupSpace | null
  changes: SyncChange[]
}

export interface ParsedBackup {
  isLegacy: boolean
  sources: BackupSource[]
  notes: BackupNotes
}

export interface MonthTotal {
  month: string
  count: number
  totalCents: number
}

export const NEW_SPACE = 'new'

export interface ImportSource {
  /** Dove andrà: ID di uno spazio, oppure `NEW_SPACE` */
  target: string
  /** Nome dello spazio nel file, null se il file non ne ha */
  name: string | null
  expenses: number
}

export interface ImportSummary {
  isLegacy: boolean
  /** Contenuto del file, senza i record eliminati */
  categories: number
  expenses: number
  totalCents: number
  months: MonthTotal[]
  /** Effetto sui dati già presenti, contando ogni tipo di record */
  added: number
  updated: number
  unchanged: number
  /** Spese di un import precedente che non sono più nel file della vecchia app */
  missing: number
  notes: BackupNotes
  sources: ImportSource[]
  /** Spazi in cui si può importare */
  destinations: Array<{ id: string, name: string }>
}

export interface ImportSpace {
  id: string
  name: string
  isRemote: boolean
}

export interface ImportContext {
  spaces: ImportSpace[]
  /** Tutti i record di ogni spazio, compresi quelli eliminati */
  records: Map<string, SyncChange[]>
  /** Spazio proposto per un file che non ne indica uno conosciuto */
  defaultSpaceId: string | null
  /** Destinazione di ogni spazio del file, come in `ImportSource` */
  targets?: string[]
}

export interface ImportPlan {
  newSpaces: BackupSpace[]
  writes: Array<{ spaceId: string, changes: SyncChange[], ids: Map<string, string> }>
  summary: ImportSummary
}

export const rowColumns = (table: SyncTable) =>
  ['id', 'created_at', 'updated_at', 'deleted_at', ...Object.keys(syncTables[table])].join(', ')

/** Comprende i record eliminati, così un import non li fa ricomparire sugli altri dispositivi. */
export function createBackup(spaces: Array<{ space: BackupSpace, rows: SpaceRows }>, exportedAt: Date): string {
  return JSON.stringify({
    format: FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    spaces: spaces.map(({ space: { id, name, color, icon }, rows }) => ({ id, name, color, icon, ...rows }))
  }, null, 2)
}

/** Valori dei campi che i file meno recenti non hanno. */
const missingValues = (table: SyncTable, row: Row): Row => ({
  categories: {},
  expenses: { generation: 0 },
  planned_expenses: { saving_from: toIsoDate(new Date(Number(row?.created_at))) }
})[table]

function parseRows(rows: Partial<SpaceRows>): SyncChange[] {
  return syncTableNames.flatMap((table) => {
    const ids = new Set<string>()

    return (rows[table] ?? []).map((row, index) => {
      try {
        const change = parseChange(changeFromRow(table, { ...missingValues(table, row), ...row }))

        if (ids.has(change.id))
          throw new TypeError('Duplicated id')

        ids.add(change.id)
        return change
      } catch {
        throw new BackupError('invalid', table, index + 1)
      }
    })
  })
}

/** Una versione di prova trasformava le spese in trasferimenti, con lo stesso ID: tornano spese. */
function restoreConverted({ expenses, transfers }: SpaceRows & { transfers?: unknown }): Row[] {
  const converted = new Map((Array.isArray(transfers) ? transfers as Row[] : [])
    .filter(transfer => transfer?.deleted_at === null)
    .map(transfer => [transfer.id, transfer]))

  return expenses.map((row) => {
    const transfer = converted.get(row?.id)

    if (!transfer || row.deleted_at === null)
      return row

    const { date, amount_cents, note } = transfer
    return { ...row, date, amount_cents, note, deleted_at: null, updated_at: Number(row.updated_at) + 1, generation: Number(row.generation) + 1 } as Row
  })
}

function parseSpace(input: unknown): BackupSource {
  const space = input as BackupSpace & SpaceRows
  const isValid = typeof space === 'object' && space !== null && isId(space.id)
    && typeof space.name === 'string' && space.name.length <= 200
    && /^[a-z]{1,30}$/.test(space.color) && /^[a-z0-9-]{1,60}$/.test(space.icon)
    && Array.isArray(space.categories) && Array.isArray(space.expenses)
    // Assenti nei file precedenti alla versione 4
    && (space.planned_expenses === undefined || Array.isArray(space.planned_expenses))

  if (!isValid)
    throw new BackupError('unknown')

  const { id, name, color, icon } = space
  return { space: { id, name, color, icon }, changes: parseRows({ ...space, expenses: restoreConverted(space) }) }
}

/** Controlla tutto il file prima di restituirlo: o è valido per intero, o solleva un errore. */
export function parseBackup(content: string): ParsedBackup {
  let data: Record<string, unknown>

  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ''))
  } catch {
    throw new BackupError('unreadable')
  }

  if (typeof data !== 'object' || data === null)
    throw new BackupError('unknown')

  const isLegacy = data.format === undefined
  const notes = { withoutAmount: 0, rounded: 0, withoutCategory: 0 }

  if (!isLegacy) {
    if (data.format !== FORMAT || !Number.isSafeInteger(data.version))
      throw new BackupError('unknown')

    if ((data.version as number) > BACKUP_VERSION)
      throw new BackupError('newer')

    if ((data.version as number) >= 2) {
      if (!Array.isArray(data.spaces) || data.spaces.length === 0)
        throw new BackupError('unknown')

      const sources = data.spaces.map(parseSpace)

      if (new Set(sources.map(({ space }) => space!.id)).size < sources.length)
        throw new BackupError('unknown')

      return { isLegacy, sources, notes }
    }
  }

  const { categories, expenses } = data

  if (!Array.isArray(categories) || !Array.isArray(expenses))
    throw new BackupError('unknown')

  const legacy = isLegacy ? parseLegacyDump(categories, expenses) : null

  return {
    isLegacy,
    sources: [{ space: null, changes: parseRows(legacy?.rows ?? { categories, expenses }) }],
    notes: legacy?.notes ?? notes
  }
}

const isActive = ({ deletedAt }: SyncChange) => deletedAt === null
/** Record importato dalla vecchia app e mai modificato in quella nuova. */
const isUntouched = ({ createdAt, updatedAt, deletedAt }: SyncChange) => deletedAt === null && createdAt === updatedAt

function resolve(change: SyncChange, current: SyncChange | undefined, { isLegacy }: ParsedBackup): SyncChange | null {
  if (!current)
    return change

  if (!isLegacy)
    return isNewer(change, current) ? change : null

  // La vecchia app non registra le date di modifica: si aggiorna solo ciò che qui nessuno ha toccato
  const isSame = Object.entries(change.values).every(([column, value]) => current.values[column] === value)

  if (isSame || !isUntouched(current))
    return null

  const time = Math.max(change.createdAt, current.createdAt + 1)
  return { ...change, createdAt: time, updatedAt: time }
}

/** Ogni riferimento deve indicare un record del file o già presente nello spazio. */
function assertReferences(changes: SyncChange[], isKnown: (key: string) => boolean) {
  for (const table of syncTableNames) {
    const references = syncReferences.filter(reference => reference.table === table)

    for (const [index, { values }] of changes.filter(change => change.table === table).entries())
      for (const { column, target } of references)
        if (values[column] !== null && !isKnown(recordKey(target, values[column] as string)))
          throw new BackupError('invalid', table, index + 1)
  }
}

function monthTotals(expenses: SyncChange[]): MonthTotal[] {
  const months = new Map<string, MonthTotal>()

  for (const { values } of expenses) {
    const month = (values.date as string).slice(0, 7)
    const total = months.get(month) ?? { month, count: 0, totalCents: 0 }
    months.set(month, { month, count: total.count + 1, totalCents: total.totalCents + (values.amount_cents as number) })
  }

  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month))
}

/** Spazio proposto: lo stesso del file se c'è già, altrimenti quello aperto. */
function defaultTarget(source: BackupSource, isOnly: boolean, { spaces, records, defaultSpaceId }: ImportContext): string {
  const current = spaces.find(({ id }) => id === defaultSpaceId)

  if (source.space && spaces.some(({ id }) => id === source.space!.id))
    return source.space.id

  // Ripristino su un dispositivo vuoto: lo spazio torna com'era, e un server lo riconoscerà
  const isEmpty = current && !current.isRemote && !records.get(current.id)?.length

  return !current || (source.space && (!isOnly || isEmpty)) ? NEW_SPACE : current.id
}

/** Confronta il file con i dati già presenti e decide che cosa scrivere, senza farlo. */
export function planImport(backup: ParsedBackup, context: ImportContext): ImportPlan {
  const { spaces, targets } = context
  const records = new Map([...context.records].map(([id, changes]) => [id, new Map(changes.map(change => [recordKey(change.table, change.id), change]))]))
  const newSpaces: BackupSpace[] = []
  const writes: ImportPlan['writes'] = []
  const sources: ImportSource[] = []
  let [added, updated, total, missing] = [0, 0, 0, 0]

  for (const [index, source] of backup.sources.entries()) {
    const target = targets?.[index] ?? defaultTarget(source, backup.sources.length === 1, context)
    let space = spaces.find(({ id }) => id === target)

    if (!space) {
      if (target !== NEW_SPACE)
        throw new TypeError('Unknown space')

      const isKnown = spaces.some(({ id }) => id === source.space?.id)
      const created = { name: '', color: 'teal', icon: 'user', ...source.space, id: source.space && !isKnown ? source.space.id : createId() }
      newSpaces.push(created)
      space = { ...created, isRemote: false }
    }

    const { id: spaceId, isRemote } = space
    const current = records.get(spaceId) ?? new Map<string, SyncChange>()
    records.set(spaceId, current)

    const { changes, ids } = relocate(source.changes, {
      spaceId,
      keepIds: !isRemote || spaceId === source.space?.id,
      existing: [...current.values()],
      isTaken: key => [...records].some(([id, items]) => id !== spaceId && items.has(key))
    })

    const inFile = new Set(changes.map(({ table, id }) => recordKey(table, id)))
    assertReferences(changes, key => inFile.has(key) || current.has(key))

    const accepted = changes.flatMap(change => resolve(change, current.get(recordKey(change.table, change.id)), backup) ?? [])

    const news = accepted.filter(({ table, id }) => !current.has(recordKey(table, id))).length
    added += news
    updated += accepted.length - news
    total += source.changes.length

    if (backup.isLegacy)
      missing += [...current].filter(([key, change]) => change.table === 'expenses' && isActive(change) && !inFile.has(key)
        && (isLegacyExpenseId(change.id) || isLegacyExpenseId(scopedId(spaceId, change.id)))).length

    for (const change of accepted)
      current.set(recordKey(change.table, change.id), change)

    writes.push({ spaceId, changes: accepted, ids })
    sources.push({
      name: source.space?.name ?? null,
      target,
      expenses: source.changes.filter(change => change.table === 'expenses' && isActive(change)).length
    })
  }

  const contents = backup.sources.flatMap(({ changes }) => changes).filter(isActive)
  const months = monthTotals(contents.filter(({ table }) => table === 'expenses'))

  return {
    newSpaces,
    writes,
    summary: {
      isLegacy: backup.isLegacy,
      categories: contents.filter(({ table }) => table === 'categories').length,
      expenses: months.reduce((sum, { count }) => sum + count, 0),
      totalCents: months.reduce((sum, { totalCents }) => sum + totalCents, 0),
      months,
      added,
      updated,
      unchanged: total - added - updated,
      missing,
      notes: backup.notes,
      sources,
      destinations: spaces.map(({ id, name }) => ({ id, name }))
    }
  }
}
