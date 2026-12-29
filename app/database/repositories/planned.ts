import type { Expense, PlannedExpense } from '#shared/types/entities'
import { toIsoDate } from '#shared/utils/date'
import { nextDueDate, paymentId } from '#shared/utils/planned'
import type { Database } from '../database'
import { assertAmountAndDate, expenseStore, spaceOf } from './expenses'
import { createRecordStore } from './records'

export const plannedStore = createRecordStore<PlannedExpense>(
  'planned_expenses',
  { name: 'name', amountCents: 'amount_cents', categoryId: 'category_id', dueDate: 'due_date', dueDay: 'due_day', repeatMonths: 'repeat_months', savingFrom: 'saving_from' },
  row => ({
    name: row.name as string,
    amountCents: row.amount_cents as number,
    categoryId: row.category_id as string,
    dueDate: row.due_date as string,
    dueDay: row.due_day as number,
    repeatMonths: row.repeat_months as number,
    savingFrom: row.saving_from as string
  })
)

export type PlannedInput = Pick<PlannedExpense, 'name' | 'amountCents' | 'categoryId' | 'dueDate' | 'repeatMonths'>

const dayOf = (date: string) => Number(date.slice(8))

export function createPlannedRepository(database: Database) {
  return {
    /** Dalla scadenza più vicina. */
    list: async (spaceId: string): Promise<PlannedExpense[]> =>
      (await database.query('SELECT * FROM planned_expenses WHERE space_id = ? AND deleted_at IS NULL ORDER BY due_date, name', [spaceId]))
        .map(plannedStore.toEntity),

    /** Lo spazio è quello della categoria. */
    async create(input: PlannedInput): Promise<PlannedExpense> {
      assertAmountAndDate({ date: input.dueDate, amountCents: input.amountCents })

      return database.transaction(async (tx) => {
        const spaceId = await spaceOf(tx, input.categoryId)

        if (!spaceId)
          throw new Error('Unknown category')

        return plannedStore.insert(tx, {
          ...input,
          spaceId,
          name: input.name.trim(),
          dueDay: dayOf(input.dueDate),
          savingFrom: toIsoDate(new Date(tx.now()))
        })
      })
    },

    async update(id: string, input: PlannedInput): Promise<PlannedExpense> {
      assertAmountAndDate({ date: input.dueDate, amountCents: input.amountCents })

      return database.transaction(async (tx) => {
        const { spaceId, dueDate, dueDay } = await plannedStore.find(tx, id)

        if (await spaceOf(tx, input.categoryId) !== spaceId)
          throw new Error('The category belongs to another space')

        return plannedStore.update(tx, id, {
          ...input,
          name: input.name.trim(),
          dueDay: input.dueDate === dueDate ? dueDay : dayOf(input.dueDate)
        })
      })
    },

    /**
     * Registra la spesa e prepara la scadenza successiva, stimata con l'importo appena pagato.
     * Se non si ripete, la previsione ha finito il suo compito e viene eliminata.
     */
    async pay(planned: PlannedExpense, { date, amountCents }: { date: string, amountCents: number }): Promise<Expense> {
      assertAmountAndDate({ date, amountCents })

      return database.transaction(async (tx) => {
        const { id, dueDate, deletedAt, name, categoryId, spaceId, ...rest } = await plannedStore.find(tx, planned.id)

        // Nel frattempo può averla confermata un altro dispositivo
        if (deletedAt !== null || dueDate !== planned.dueDate)
          throw new Error('Already paid')

        const expense = await expenseStore.replace(tx, { spaceId, date, amountCents, categoryId, note: name, placeId: null }, paymentId(id, dueDate))
        const next = nextDueDate({ dueDate, ...rest })
        await (next ? plannedStore.update(tx, id, { dueDate: next, amountCents, savingFrom: date }) : plannedStore.remove(tx, id))
        return expense
      })
    },

    /** Annulla `pay`. */
    revertPayment: ({ id, dueDate, amountCents, savingFrom }: PlannedExpense, expenseId: string): Promise<void> =>
      database.transaction(async (tx) => {
        await expenseStore.remove(tx, expenseId)
        await plannedStore.restore(tx, id)
        await plannedStore.update(tx, id, { dueDate, amountCents, savingFrom })
      }),

    remove: (id: string): Promise<PlannedExpense> => database.transaction(tx => plannedStore.remove(tx, id)),
    restore: (id: string): Promise<PlannedExpense> => database.transaction(tx => plannedStore.restore(tx, id))
  }
}
