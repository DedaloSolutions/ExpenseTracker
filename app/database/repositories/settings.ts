import type { Database } from '../database'

/** Impostazioni di questo dispositivo: non vengono sincronizzate. */
export function createSettingsRepository(database: Database) {
  return {
    async get(key: string): Promise<unknown> {
      const [row] = await database.query<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])
      return row ? JSON.parse(row.value) : undefined
    },

    set: (key: string, value: unknown): Promise<void> =>
      database.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, JSON.stringify(value)])
  }
}
