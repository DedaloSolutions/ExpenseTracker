import type { Expense, Place } from '#shared/types/entities'
import { MAX_REMINDER_PLACES, PLACE_RADIUS, REMINDER_MIN_EXPENSES, findPlace, isUsable, type Position } from '#shared/utils/places'
import type { Database, SqlExecutor } from '../database'
import { expenseStore } from './expenses'
import { createRecordStore } from './records'

export interface PlaceSummary extends Place {
  expenseCount: number
  /** Ultime spese inserite qui, dalla più recente */
  recent: Expense[]
}

export interface ReminderPlace {
  id: string
  /** Vuoto se l'utente non l'ha scelto */
  name: string
  latitude: number
  longitude: number
  categoryName: string
}

const RECENT_EXPENSES = 3

const store = createRecordStore<Place>(
  'places',
  { name: 'name', latitude: 'latitude', longitude: 'longitude', radiusMeters: 'radius_meters', ignored: 'ignored' },
  row => ({
    name: row.name as string,
    latitude: row.latitude as number,
    longitude: row.longitude as number,
    radiusMeters: row.radius_meters as number,
    ignored: row.ignored === 1
  })
)

/**
 * Luoghi riconosciuti su questo dispositivo. Non vengono mai sincronizzati, quindi collegarli a una spesa
 * non ne cambia la data di modifica, ed eliminarli cancella davvero le posizioni.
 */
export function createPlaceRepository(database: Database) {
  const listAll = async (sql: SqlExecutor) => (await sql.query('SELECT * FROM places')).map(store.toEntity)

  const link = (tx: SqlExecutor, expenseId: string, placeId: string) =>
    tx.run('UPDATE expenses SET place_id = ? WHERE id = ? AND deleted_at IS NULL', [placeId, expenseId])

  async function list(): Promise<PlaceSummary[]> {
    return database.transaction(async (tx) => {
      const expenses = (await tx.query('SELECT * FROM expenses WHERE place_id IS NOT NULL AND deleted_at IS NULL ORDER BY created_at DESC'))
        .map(expenseStore.toEntity)

      return (await listAll(tx))
        .map((place) => {
          const here = expenses.filter(({ placeId }) => placeId === place.id)
          return { ...place, expenseCount: here.length, recent: here.slice(0, RECENT_EXPENSES) }
        })
        .sort((a, b) => b.expenseCount - a.expenseCount || a.createdAt - b.createdAt)
    })
  }

  return {
    list,

    get: async (id: string): Promise<PlaceSummary | null> => (await list()).find(place => place.id === id) ?? null,

    /** Collega la spesa al luogo in cui è stata inserita, creandolo se è nuovo. */
    attachPosition: (expenseId: string, position: Position): Promise<void> =>
      database.transaction(async (tx) => {
        // La spesa può essere già stata annullata mentre il telefono cercava la posizione
        const [expense] = await tx.query('SELECT id FROM expenses WHERE id = ? AND deleted_at IS NULL', [expenseId])

        if (!expense || !isUsable(position))
          return

        const place = findPlace(position, await listAll(tx)) ?? await store.insert(tx, {
          name: '',
          latitude: position.latitude,
          longitude: position.longitude,
          radiusMeters: PLACE_RADIUS,
          ignored: false
        })

        await link(tx, expenseId, place.id)
      }),

    /** Per le spese aggiunte da un promemoria: il luogo è già noto, anche se nel frattempo ci si è spostati. */
    attachPlace: (expenseId: string, placeId: string): Promise<void> =>
      database.transaction(async (tx) => {
        if ((await tx.query('SELECT id FROM places WHERE id = ?', [placeId])).length > 0)
          await link(tx, expenseId, placeId)
      }),

    /** @returns Null se nel frattempo il luogo è stato eliminato */
    update: (id: string, { name, ignored }: { name?: string, ignored?: boolean }): Promise<Place | null> =>
      database.transaction(async tx =>
        (await tx.query('SELECT id FROM places WHERE id = ?', [id])).length > 0
          ? store.update(tx, id, { name: name?.trim(), ignored })
          : null),

    remove: (id: string): Promise<void> =>
      database.transaction(async (tx) => {
        await tx.run('UPDATE expenses SET place_id = NULL WHERE place_id = ?', [id])
        await tx.run('DELETE FROM places WHERE id = ?', [id])
      }),

    removeAll: (): Promise<void> =>
      database.transaction(async (tx) => {
        await tx.run('UPDATE expenses SET place_id = NULL WHERE place_id IS NOT NULL')
        await tx.run('DELETE FROM places')
      }),

    /** Luoghi per cui inviare promemoria, dal più usato. */
    async forReminders(): Promise<ReminderPlace[]> {
      const names = new Map((await database.query<{ id: string, name: string }>('SELECT id, name FROM categories WHERE deleted_at IS NULL'))
        .map(({ id, name }) => [id, name]))

      return (await list())
        .filter(({ ignored, expenseCount }) => !ignored && expenseCount >= REMINDER_MIN_EXPENSES)
        .slice(0, MAX_REMINDER_PLACES)
        .map(({ id, name, latitude, longitude, recent }) =>
          ({ id, name, latitude, longitude, categoryName: names.get(recent[0]!.categoryId) ?? '' }))
    }
  }
}
