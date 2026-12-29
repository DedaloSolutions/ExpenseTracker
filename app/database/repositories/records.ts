import type { SpacedEntity, SyncedEntity } from '#shared/types/entities'
import { createId } from '#shared/utils/create-id'
import type { SqlExecutor, SqlRow, SqlValue } from '../database'

/** Collega ogni proprietà alla sua colonna. */
export type Columns<T extends SyncedEntity> = Record<Exclude<keyof T, keyof SpacedEntity>, string>

type Input<T extends SyncedEntity> = Omit<T, keyof SpacedEntity> & (T extends SpacedEntity ? { spaceId: string } : unknown)

/**
 * Operazioni comuni ai record sincronizzati: ID, date di modifica
 * e cancellazione logica sono gestiti solo qui.
 */
export function createRecordStore<T extends SyncedEntity>(
  table: string,
  columns: Columns<T>,
  fromRow: (row: SqlRow) => Omit<T, keyof SpacedEntity>
) {
  const fields = Object.entries(columns) as Array<[keyof T, string]>

  const toEntity = (row: SqlRow) => ({
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    // I luoghi non appartengono a uno spazio
    ...(row.space_id === undefined ? {} : { spaceId: row.space_id }),
    ...fromRow(row)
  }) as T

  const toSql = (value: unknown) => (typeof value === 'boolean' ? Number(value) : value) as SqlValue

  const toValues = (input: Input<T>) => Object.entries(input).flatMap(([field, value]): Array<[string, SqlValue]> => {
    if (field === 'spaceId')
      return [['space_id', value as string]]

    return field in columns ? [[columns[field as keyof Columns<T>], toSql(value)]] : []
  })

  async function find(sql: SqlExecutor, id: string): Promise<T> {
    const [row] = await sql.query(`SELECT * FROM ${table} WHERE id = ?`, [id])

    if (!row)
      throw new Error(`Record ${id} not found in ${table}`)

    return toEntity(row)
  }

  /**
   * Salva i valori indicati e aggiorna la data di modifica, che non torna mai indietro.
   * @param isFinal Vince anche su una modifica più recente fatta offline altrove, vedi `isNewer`
   */
  async function write(sql: SqlExecutor, id: string, values: Array<[string, SqlValue]>, isFinal = false): Promise<T> {
    const { updatedAt } = await find(sql, id)
    const assignments = [...values, ['updated_at', Math.max(sql.now(), updatedAt + 1)] as [string, SqlValue]]

    await sql.run(
      `UPDATE ${table} SET ${assignments.map(([column]) => `${column} = ?`).join(', ')}${isFinal ? ', generation = generation + 1' : ''} WHERE id = ?`,
      [...assignments.map(([, value]) => value), id]
    )

    return find(sql, id)
  }

  /** Ora di modifica per gli aggiornamenti di più righe insieme: vuole `now()` come parametro. */
  const TOUCH = 'updated_at = MAX(?, updated_at + 1)'

  async function insert(sql: SqlExecutor, input: Input<T>, id: string = createId()): Promise<T> {
    const now = sql.now()
    const values = toValues(input)
    const names = ['id', 'created_at', 'updated_at', ...values.map(([column]) => column)]

    await sql.run(
      `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      [id, now, now, ...values.map(([, value]) => value)]
    )

    return find(sql, id)
  }

  return {
    toEntity,
    find,
    insert,

    /** Crea il record con questo ID o, se c'è già, lo ripristina con i nuovi valori. */
    async replace(sql: SqlExecutor, input: Input<T>, id: string): Promise<T> {
      if ((await sql.query(`SELECT id FROM ${table} WHERE id = ?`, [id])).length === 0)
        return insert(sql, input, id)

      return write(sql, id, [...toValues(input), ['deleted_at', null]], true)
    },

    /** Aggiorna più record in una volta: attraversare il ponte con Android per ognuno sarebbe lento. */
    async updateAll(sql: SqlExecutor, ids: string[], assignment: string, params: SqlValue[] = []): Promise<void> {
      for (let start = 0; start < ids.length; start += 500) {
        const chunk = ids.slice(start, start + 500)
        await sql.run(
          `UPDATE ${table} SET ${assignment}, ${TOUCH} WHERE id IN (${chunk.map(() => '?').join(', ')})`,
          [...params, sql.now(), ...chunk]
        )
      }
    },

    async update(sql: SqlExecutor, id: string, patch: Partial<Omit<T, keyof SpacedEntity>>): Promise<T> {
      const current = await find(sql, id)
      const changes = fields
        .filter(([field]) => {
          const value = (patch as Partial<T>)[field]
          return value !== undefined && toSql(value) !== toSql(current[field])
        })
        .map(([field, column]): [string, SqlValue] => [column, toSql((patch as Partial<T>)[field])])

      return changes.length > 0 ? write(sql, id, changes) : current
    },

    remove: (sql: SqlExecutor, id: string, { isFinal = false } = {}) => write(sql, id, [['deleted_at', sql.now()]], isFinal),
    restore: (sql: SqlExecutor, id: string, { isFinal = false } = {}) => write(sql, id, [['deleted_at', null]], isFinal)
  }
}
