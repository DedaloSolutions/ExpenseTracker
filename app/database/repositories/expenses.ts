import type { CategoryTotal, DailyTotal, EntityInput, Expense } from '#shared/types/entities'
import { isIsoDate, type DateRange } from '#shared/utils/date'
import { scopedId } from '#shared/utils/scoped-id'
import type { Database, SqlExecutor, SqlValue } from '../database'
import { createRecordStore } from './records'

export const expenseStore = createRecordStore<Expense>(
  'expenses',
  { date: 'date', amountCents: 'amount_cents', note: 'note', categoryId: 'category_id', placeId: 'place_id' },
  row => ({
    date: row.date as string,
    amountCents: row.amount_cents as number,
    note: row.note as string,
    categoryId: row.category_id as string,
    placeId: row.place_id as string | null
  })
)

export interface ExpenseFilter extends DateRange {
  spaceId: string
}

export type NewExpense = Pick<Expense, 'date' | 'amountCents' | 'categoryId'>
  & Partial<Pick<Expense, 'note' | 'placeId'>>

export function assertAmountAndDate({ date, amountCents }: { date?: string, amountCents?: number }) {
  if (date !== undefined && !isIsoDate(date))
    throw new Error(`Invalid date: ${date}`)

  if (amountCents !== undefined && (!Number.isSafeInteger(amountCents) || amountCents < 0))
    throw new Error(`Invalid amount: ${amountCents}`)
}

/** Condizioni SQL per le spese attive del filtro. */
const toSql = ({ spaceId, from, to }: ExpenseFilter): { where: string, params: SqlValue[] } =>
  ({ where: 'deleted_at IS NULL AND space_id = ? AND date BETWEEN ? AND ?', params: [spaceId, from, to] })

export async function spaceOf(tx: SqlExecutor, categoryId: string): Promise<string | null> {
  const [row] = await tx.query<{ space_id: string }>('SELECT space_id FROM categories WHERE id = ?', [categoryId])
  return row?.space_id ?? null
}

export function createExpenseRepository(database: Database) {
  return {
    /** Spese del periodo, estremi inclusi, dalla più recente. */
    async list(filter: ExpenseFilter): Promise<Expense[]> {
      const { where, params } = toSql(filter)
      return (await database.query(`SELECT * FROM expenses WHERE ${where} ORDER BY date DESC, created_at DESC`, params)).map(expenseStore.toEntity)
    },

    totalsByCategory(filter: ExpenseFilter): Promise<CategoryTotal[]> {
      const { where, params } = toSql(filter)
      return database.query<CategoryTotal>(
        `SELECT category_id AS categoryId, SUM(amount_cents) AS totalCents FROM expenses
         WHERE ${where} GROUP BY category_id ORDER BY totalCents DESC`, params
      )
    },

    /** Solo i giorni con almeno una spesa, dal più vecchio. */
    totalsByDay(filter: ExpenseFilter): Promise<DailyTotal[]> {
      const { where, params } = toSql(filter)
      return database.query<DailyTotal>(
        `SELECT date, SUM(amount_cents) AS totalCents, COUNT(*) AS count FROM expenses
         WHERE ${where} GROUP BY date ORDER BY date`, params
      )
    },

    /** Quante spese ha ogni categoria negli ultimi tre mesi, in tutti gli spazi. */
    recentUsage(): Promise<Array<{ categoryId: string, count: number }>> {
      return database.query(
        `SELECT category_id AS categoryId, COUNT(*) AS count FROM expenses
         WHERE deleted_at IS NULL AND date >= date('now', '-3 months') GROUP BY category_id`
      )
    },

    async countByCategory(categoryId: string): Promise<number> {
      const [row] = await database.query<{ count: number }>(
        'SELECT COUNT(*) AS count FROM expenses WHERE deleted_at IS NULL AND category_id = ?', [categoryId]
      )
      return row!.count
    },

    /** @returns Null se la spesa non esiste o è stata eliminata, anche da un altro dispositivo */
    async get(id: string): Promise<Expense | null> {
      const [row] = await database.query('SELECT * FROM expenses WHERE id = ? AND deleted_at IS NULL', [id])
      return row ? expenseStore.toEntity(row) : null
    },

    /** Lo spazio è quello della categoria. */
    async create({ note = '', placeId = null, ...input }: NewExpense): Promise<Expense> {
      assertAmountAndDate(input)

      return database.transaction(async (tx) => {
        const spaceId = await spaceOf(tx, input.categoryId)

        if (!spaceId)
          throw new Error('Unknown category')

        return expenseStore.insert(tx, { ...input, spaceId, note, placeId })
      })
    },

    async update(id: string, patch: Partial<EntityInput<Expense>>): Promise<Expense> {
      assertAmountAndDate(patch)

      return database.transaction(async (tx) => {
        const { spaceId } = await expenseStore.find(tx, id)

        if (patch.categoryId && await spaceOf(tx, patch.categoryId) !== spaceId)
          throw new Error('The category belongs to another space')

        return expenseStore.update(tx, id, patch)
      })
    },

    /**
     * Sposta la spesa nello spazio della categoria indicata: la elimina da quello attuale e la ricrea nell'altro,
     * così chi non vede la destinazione non ne riceve i dati.
     */
    move: (id: string, categoryId: string): Promise<Expense> =>
      database.transaction(async (tx) => {
        const { spaceId: origin, date, amountCents, note, placeId } = await expenseStore.find(tx, id)
        const spaceId = await spaceOf(tx, categoryId)

        if (!spaceId || spaceId === origin)
          throw new Error('Choose a category of another space')

        await expenseStore.remove(tx, id, { isFinal: true })

        return expenseStore.replace(tx, { spaceId, date, amountCents, note, categoryId, placeId }, scopedId(spaceId, id))
      }),

    /** Annulla `move`. */
    revertMove: (originalId: string, movedId: string): Promise<void> =>
      database.transaction(async (tx) => {
        await expenseStore.remove(tx, movedId, { isFinal: true })
        await expenseStore.restore(tx, originalId, { isFinal: true })
      }),

    remove: (id: string): Promise<Expense> =>
      database.transaction(tx => expenseStore.remove(tx, id)),

    restore: (id: string): Promise<Expense> =>
      database.transaction(tx => expenseStore.restore(tx, id))
  }
}
