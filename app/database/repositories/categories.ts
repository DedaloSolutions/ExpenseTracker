import type { Category, EntityInput } from '#shared/types/entities'
import { scopedId } from '#shared/utils/scoped-id'
import type { Database } from '../database'
import { createRecordStore } from './records'
import { expenseStore } from './expenses'
import { plannedStore } from './planned'

export const categoryStore = createRecordStore<Category>(
  'categories',
  { name: 'name', color: 'color', icon: 'icon', position: 'position' },
  row => ({
    name: row.name as string,
    color: row.color as string,
    icon: row.icon as string,
    position: row.position as number
  })
)

export type CategoryInput = Omit<EntityInput<Category>, 'position'>

export function createCategoryRepository(database: Database) {
  return {
    /**
     * Categorie di tutti gli spazi.
     * @param options.includeDeleted Utile per mostrare le vecchie spese di categorie eliminate
     */
    async list({ includeDeleted = false } = {}): Promise<Category[]> {
      const rows = await database.query(
        `SELECT * FROM categories ${includeDeleted ? '' : 'WHERE deleted_at IS NULL'} ORDER BY position, name`
      )
      return rows.map(categoryStore.toEntity)
    },

    /** Aggiunge la categoria in fondo all'elenco. */
    create: (spaceId: string, input: CategoryInput): Promise<Category> =>
      database.transaction(async (tx) => {
        const [row] = await tx.query<{ next: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM categories WHERE space_id = ?', [spaceId])
        return categoryStore.insert(tx, { ...input, spaceId, name: input.name.trim(), position: row!.next })
      }),

    /**
     * Aggiunge le categorie suggerite. Gli ID dipendono solo dallo spazio: se due dispositivi
     * le aggiungono prima di sincronizzarsi, non nascono doppioni.
     */
    addSuggested: (spaceId: string, suggestions: Array<CategoryInput & { id: string }>): Promise<void> =>
      database.transaction(async (tx) => {
        for (const [position, { id: originalId, ...input }] of suggestions.entries()) {
          const id = scopedId(spaceId, originalId)
          // Prima degli spazi l'ID era quello originale
          const [known] = await tx.query<{ id: string }>('SELECT id FROM categories WHERE space_id = ? AND id IN (?, ?)', [spaceId, id, originalId])

          if (known)
            await categoryStore.restore(tx, known.id)
          else
            await categoryStore.insert(tx, { ...input, spaceId, position }, id)
        }
      }),

    update: (id: string, patch: Partial<EntityInput<Category>>): Promise<Category> =>
      database.transaction(tx => categoryStore.update(tx, id, { ...patch, name: patch.name?.trim() })),

    /**
     * Elimina la categoria senza mai eliminare le sue spese: passano a `moveExpensesTo`
     * oppure restano collegate alla categoria eliminata, che conserva nome e colore.
     */
    remove: (id: string, { moveExpensesTo }: { moveExpensesTo?: string } = {}): Promise<Category> =>
      database.transaction(async (tx) => {
        if (moveExpensesTo !== undefined) {
          const target = await categoryStore.find(tx, moveExpensesTo)
          const { spaceId } = await categoryStore.find(tx, id)

          if (target.id === id || target.deletedAt !== null || target.spaceId !== spaceId)
            throw new Error('Expenses must be moved to another active category')

          const expenses = await tx.query<{ id: string }>('SELECT id FROM expenses WHERE category_id = ?', [id])
          await expenseStore.updateAll(tx, expenses.map(expense => expense.id), 'category_id = ?', [moveExpensesTo])

          const planned = await tx.query<{ id: string }>('SELECT id FROM planned_expenses WHERE category_id = ?', [id])
          await plannedStore.updateAll(tx, planned.map(item => item.id), 'category_id = ?', [moveExpensesTo])
        }

        return categoryStore.remove(tx, id)
      }),

    restore: (id: string): Promise<Category> =>
      database.transaction(tx => categoryStore.restore(tx, id))
  }
}
