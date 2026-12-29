import type { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js'
import type { SqlConnection, SqlRow } from '../database'

/** Dove viene conservato il file del database. */
export interface DatabaseStorage {
  /** Cambia a ogni salvataggio: serve a capire se un'altra scheda ha scritto. */
  revision(): Promise<string | undefined>
  load(): Promise<Uint8Array | undefined>
  /** Fallisce se la revisione salvata non è più `previous`, per non sovrascrivere un'altra scheda. */
  save(data: Uint8Array, previous: string | undefined): Promise<string>
  /** Accesso esclusivo tra più schede dello stesso browser. */
  lock<T>(work: () => Promise<T>): Promise<T>
}

export async function openSqlJs(sql: SqlJsStatic, storage?: DatabaseStorage): Promise<SqlConnection> {
  let database: SqlJsDatabase | undefined
  let revision: string | undefined
  let dirty = false

  const enableForeignKeys = () => current().run('PRAGMA foreign_keys = ON')

  function current(): SqlJsDatabase {
    if (!database)
      throw new Error('Database not loaded')

    return database
  }

  async function reload() {
    const latest = await storage?.revision()

    if (database && latest === revision)
      return

    const data = await storage?.load()
    database?.close()
    database = new sql.Database(data)
    revision = latest
    enableForeignKeys()
  }

  async function persist() {
    if (!storage || !dirty)
      return

    dirty = false

    try {
      const data = current().export()
      // export() riapre il database e azzera le impostazioni della connessione
      enableForeignKeys()
      revision = await storage.save(data, revision)
    } catch (error) {
      // Il salvataggio è fallito: scarto la copia in memoria e riparto da quella salvata
      database?.close()
      database = undefined
      throw error
    }
  }

  await reload()

  return {
    async query<T extends object = SqlRow>(query: string, params: Array<string | number | null> = []) {
      const statement = current().prepare(query)

      try {
        const rows: T[] = []
        statement.bind(params)

        while (statement.step())
          rows.push(statement.getAsObject() as T)

        return rows
      } finally {
        statement.free()
      }
    },
    async run(query, params = []) {
      dirty = true
      current().run(query, params)
    },
    async begin() {
      current().run('BEGIN IMMEDIATE')
    },
    async commit() {
      current().run('COMMIT')
    },
    async rollback() {
      current().run('ROLLBACK')
      dirty = false
    },
    session(work) {
      const session = async () => {
        await reload()

        const result = await work()
        await persist()
        return result
      }

      return storage ? storage.lock(session) : session()
    }
  }
}
