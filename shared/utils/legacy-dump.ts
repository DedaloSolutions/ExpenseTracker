import { BackupError, type BackupNotes } from './backup-error'
import { categoryColors } from './category-style'
import { isIsoDate } from './date'

type Row = Record<string, string | number | null>

const EXPENSE_PREFIX = '01d0a990-0002-4000-8000-'
const CATEGORY_PREFIX = '01d0a990-0001-4000-8000-'
/** Le categorie non avevano una data: ne serve una uguale a ogni import, precedente a qualsiasi modifica. */
const CATEGORY_TIME = Date.UTC(2020, 0, 1)
/** Numero mai usato dalla vecchia app, i cui ID partono da 1. */
const NO_CATEGORY = 0

/** Dal nome si ricava un'icona plausibile, che si può sempre cambiare. */
const icons: Array<[RegExp, string]> = [
  [/benzin|carburant|gasolio|diesel/, 'fuel'],
  [/spesa|supermercat|alimentar|cibo/, 'shopping-cart'],
  [/ristorant|pizz|pranz|cen[ae]\b/, 'utensils'],
  [/\bbar\b|caff|colazion/, 'coffee'],
  [/bollett|luce|elettric|\bgas\b|energia/, 'zap'],
  [/casa|affitto|mutuo|condomin/, 'house'],
  [/auto\b|macchina|moto\b|assicuraz/, 'car'],
  [/tren|autobus|trasport/, 'train-front'],
  [/salute|medic|farmac|dentist/, 'heart-pulse'],
  [/vestit|abbigliament|scarp/, 'shirt'],
  [/telefon|internet|cellular/, 'smartphone'],
  [/viagg|vacanz/, 'plane'],
  [/regal/, 'gift'],
  [/scuola|istruzion/, 'graduation-cap'],
  [/libr/, 'book-open'],
  [/palestra|sport/, 'dumbbell'],
  [/cane|gatt|animal|veterinar/, 'paw-print'],
  [/cinema|svago|tempo libero|divertiment/, 'clapperboard'],
  [/parrucchier|barbier/, 'scissors'],
  [/riparaz|manutenzion|fai da te/, 'wrench']
]

const romeDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' })

/** ID ricavato dal vecchio numero: importare di nuovo lo stesso file ritrova gli stessi record. */
const createId = (prefix: string, id: number) => prefix + String(id).padStart(12, '0')

export const isLegacyExpenseId = (id: string) => id.startsWith(EXPENSE_PREFIX)

const isLegacyNumber = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > NO_CATEGORY && (value as number) < 1e12

/**
 * Alle nuove spese la vecchia app sommava il fuso orario: le 23:42 del 28 diventavano `28T23:42:41.056Z`, e il giorno
 * è quello scritto. Una data scelta a mano è invece un vero istante UTC, al minuto esatto: la mezzanotte del 5 era ancora il 4.
 */
function parseDate(value: unknown): { date: string, time: number } | null {
  if (typeof value !== 'string' && typeof value !== 'number')
    return null

  // Senza fuso orario il giorno è già quello scritto, qualunque sia il fuso di chi importa
  const isLocal = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(value)
  const isShifted = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value) && !/:00(\.0+)?Z$/.test(value)
  const time = new Date(isLocal ? `${value.replace(' ', 'T').slice(0, 10)}T12:00:00Z` : value).getTime()

  if (Number.isNaN(time) || time < 0)
    return null

  const date = isLocal || isShifted ? value.slice(0, 10) : romeDay.format(time)
  return isIsoDate(date) ? { date, time } : null
}

/** Accetta anche i testi, perché il vecchio database non controllava il tipo. */
function parsePrice(value: unknown): number | null {
  if (value === null || value === undefined || value === '')
    return 0

  const price = typeof value === 'string' ? Number(value.trim().replace(',', '.')) : value
  return typeof price === 'number' && Number.isFinite(price) && price >= 0 ? price : null
}

/** Converte le tabelle `category` ed `expense` della vecchia app Angular nelle righe attuali. */
export function parseLegacyDump(categories: unknown[], expenses: unknown[]): { rows: { categories: Row[], expenses: Row[] }, notes: BackupNotes } {
  const notes: BackupNotes = { withoutAmount: 0, rounded: 0, withoutCategory: 0 }
  const known = new Set<number>()

  const categoryRow = (id: number, name: string): Row => ({
    id: createId(CATEGORY_PREFIX, id),
    created_at: CATEGORY_TIME,
    updated_at: CATEGORY_TIME,
    deleted_at: null,
    name,
    // Tutto dipende solo da ID e nome, così un secondo import dà lo stesso risultato
    color: categoryColors[(id * 5) % categoryColors.length]!,
    icon: icons.find(([pattern]) => pattern.test(name.toLowerCase()))?.[1] ?? 'tag',
    position: id
  })

  const categoryRows = categories.map((input, index) => {
    const { id, name } = (input ?? {}) as { id?: unknown, name?: unknown }

    if (!isLegacyNumber(id) || typeof name !== 'string')
      throw new BackupError('invalid', 'categories', index + 1)

    known.add(id)
    return categoryRow(id, name.trim() || `Categoria ${id}`)
  })

  const expenseRows = expenses.map((input, index): Row => {
    const { id, date, price, notes: note, categoryId } = (input ?? {}) as Record<string, unknown>
    const day = parseDate(date)
    const amount = parsePrice(price)

    if (!isLegacyNumber(id) || !day || amount === null)
      throw new BackupError('invalid', 'expenses', index + 1)

    const cents = Math.round(amount * 100)
    const hasCategory = known.has(Number(categoryId))

    if (cents === 0)
      notes.withoutAmount++
    if (Math.abs(amount * 100 - cents) > 1e-6)
      notes.rounded++
    if (!hasCategory)
      notes.withoutCategory++

    return {
      id: createId(EXPENSE_PREFIX, id),
      created_at: day.time,
      updated_at: day.time,
      deleted_at: null,
      date: day.date,
      amount_cents: cents,
      note: typeof note === 'string' ? note.trim() : '',
      category_id: createId(CATEGORY_PREFIX, hasCategory ? Number(categoryId) : NO_CATEGORY)
    }
  })

  // La vecchia app poteva lasciare spese di categorie eliminate: non vanno perse
  if (notes.withoutCategory > 0)
    categoryRows.push(categoryRow(NO_CATEGORY, 'Senza categoria'))

  return { rows: { categories: categoryRows, expenses: expenseRows }, notes }
}
