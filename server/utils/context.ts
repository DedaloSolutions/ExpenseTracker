import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { H3Event } from 'h3'

let store: ServerStore | undefined

/** Il database viene aperto alla prima richiesta, non durante la build. */
export function useStore(): ServerStore {
  if (!store) {
    const path = resolve(process.env.DATABASE_PATH || '.data/expenses.sqlite')
    mkdirSync(dirname(path), { recursive: true })

    const database = new DatabaseSync(path)
    database.exec('PRAGMA journal_mode = WAL')
    store = createServerStore(database)
  }

  return store
}

export const bearerToken = (event: H3Event): string =>
  /^Bearer (.+)$/.exec(getHeader(event, 'authorization') ?? '')?.[1] ?? ''

/** Riservato ai dispositivi collegati. */
export function requireDevice(event: H3Event): Device {
  const device = useStore().authenticate(bearerToken(event))

  if (!device)
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })

  return device
}

/** Controllato a ogni richiesta: l'accesso può essere tolto in qualsiasi momento. */
export function requireSpace(event: H3Event, spaceId: unknown): string {
  const device = requireDevice(event)

  // La stessa risposta per uno spazio inesistente, così non se ne può scoprire l'ID
  if (typeof spaceId !== 'string' || !useStore().canAccess(device.id, spaceId))
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })

  return spaceId
}
