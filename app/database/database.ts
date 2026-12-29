export type SqlValue = string | number | null
export type SqlRow = Record<string, SqlValue>

/** Operazioni disponibili sia fuori sia dentro una transazione. */
export interface SqlExecutor {
  query<T extends object = SqlRow>(sql: string, params?: SqlValue[]): Promise<T[]>
  run(sql: string, params?: SqlValue[]): Promise<void>
  /** Ora da usare per le date dei record: può essere corretta in base al server. */
  now(): number
}

export interface DatabaseOptions {
  now?: () => number
  /** Richiamata dopo ogni scrittura andata a buon fine. */
  onChange?: () => void
}

export interface Database extends SqlExecutor {
  /**
   * Esegue `work` in una transazione: o viene salvato tutto, o niente.
   * Al suo interno va usato solo `tx`: usare `Database` resterebbe in attesa per sempre.
   */
  transaction<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T>
}

/** Ciò che ogni piattaforma deve fornire. */
export interface SqlConnection extends Omit<SqlExecutor, 'now'> {
  begin(): Promise<void>
  commit(): Promise<void>
  rollback(): Promise<void>
  /** Avvolge ogni operazione, ad esempio per bloccare e salvare il file. */
  session?<T>(work: () => Promise<T>): Promise<T>
}

/**
 * La connessione è una sola, quindi le operazioni vengono messe in coda:
 * una scrittura esterna non può finire per sbaglio dentro la transazione di un altro.
 */
export function createDatabase(connection: SqlConnection, { now = Date.now, onChange }: DatabaseOptions = {}): Database {
  let queue: Promise<unknown> = Promise.resolve()

  function enqueue<T>(work: (executor: SqlExecutor) => Promise<T>): Promise<T> {
    let changed = false

    const executor: SqlExecutor = {
      now,
      query: (sql, params) => connection.query(sql, params),
      run: (sql, params) => {
        changed = true
        return connection.run(sql, params)
      }
    }

    const result = queue
      .then(() => connection.session ? connection.session(() => work(executor)) : work(executor))
      .then((value) => {
        if (changed)
          onChange?.()

        return value
      })

    queue = result.catch(() => {})
    return result
  }

  return {
    now,
    query: (sql, params) => enqueue(executor => executor.query(sql, params)),
    run: (sql, params) => enqueue(executor => executor.run(sql, params)),
    transaction: work => enqueue(async (executor) => {
      await connection.begin()

      try {
        const result = await work(executor)
        await connection.commit()
        return result
      } catch (error) {
        // L'errore da mostrare è quello originale, anche se fallisce l'annullamento
        await connection.rollback().catch(() => {})
        throw error
      }
    })
  }
}
