import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite'
import type { SqlConnection, SqlRow } from '../database'

export async function openNative(name: string): Promise<SqlConnection> {
  const sqlite = new SQLiteConnection(CapacitorSQLite)

  // Dopo un ricaricamento della pagina la connessione nativa può essere ancora aperta
  await sqlite.checkConnectionsConsistency()
  const exists = (await sqlite.isConnection(name, false)).result

  const connection = exists
    ? await sqlite.retrieveConnection(name, false)
    : await sqlite.createConnection(name, false, 'no-encryption', 1, false)

  await connection.open()

  if ((await connection.isTransactionActive()).result)
    await connection.rollbackTransaction()

  return {
    async query<T extends object = SqlRow>(sql: string, params: Array<string | number | null> = []) {
      return ((await connection.query(sql, params)).values ?? []) as T[]
    },
    async run(sql, params = []) {
      // Le transazioni sono gestite da createDatabase, non dal plugin
      if (params.length > 0)
        await connection.run(sql, params, false)
      else
        await connection.execute(sql, false)
    },
    async begin() {
      await connection.beginTransaction()
    },
    async commit() {
      await connection.commitTransaction()
    },
    async rollback() {
      await connection.rollbackTransaction()
    }
  }
}
