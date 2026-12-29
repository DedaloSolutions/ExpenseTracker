import { NEW_SPACE } from '#shared/utils/backup'
import { syncTableNames } from '#shared/utils/sync'
import { createBackupRepository } from '../database/repositories/backup'
import type { Database } from '../database/database'
import { createDemoBackup } from './data'

/** Sostituisce tutti i dati di questo browser con quelli inventati. Le preferenze restano. */
export async function resetDemo(database: Database, locale: string): Promise<void> {
  await database.transaction(async (tx) => {
    for (const table of [...syncTableNames].reverse())
      await tx.run(`DELETE FROM ${table}`)

    await tx.run('DELETE FROM places')
    await tx.run('DELETE FROM spaces')
  })

  await createBackupRepository(database).import(createDemoBackup(new Date(), locale), { targets: [NEW_SPACE, NEW_SPACE] })
}
