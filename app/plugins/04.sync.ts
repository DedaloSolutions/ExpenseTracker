import { useDebounceFn, useEventListener } from '@vueuse/core'
import { OFFSET_KEY, countPending, detachSpaces, synchronize } from '~/sync/engine'
import { SyncError, type SyncErrorKind } from '~/sync/errors'
import { createHttpTransport, pairDevice, unpairDevice } from '~/sync/transport'

interface Connection {
  url: string
  token: string
}

const CONNECTION_KEY = 'sync.connection'
const LAST_SYNC_KEY = 'sync.lastAt'

/** Sincronizzazione facoltativa: senza server collegato non fa nulla. */
export default defineNuxtPlugin({
  name: 'sync',
  dependsOn: ['database'],
  async setup({ $clock, $database, $dataVersion, $repositories: { settings } }) {
    const state = reactive({
      /** Indirizzo del server, null se non collegato */
      url: null as string | null,
      syncing: false,
      error: null as SyncErrorKind | null,
      lastAt: null as number | null,
      pending: 0
    })

    let connection: Connection | null = null
    let running: Promise<void> | undefined

    $clock.setOffset(Number(await settings.get(OFFSET_KEY) ?? 0))

    async function refresh() {
      connection = (await settings.get(CONNECTION_KEY) ?? null) as Connection | null
      state.url = connection?.url ?? null
      state.lastAt = (await settings.get(LAST_SYNC_KEY) ?? null) as number | null
      state.pending = await countPending($database)
    }

    async function execute({ url, token }: Connection) {
      state.syncing = true

      try {
        await synchronize($database, createHttpTransport(url, token), $clock)
        await settings.set(LAST_SYNC_KEY, Date.now())
        state.error = null
      } catch (error) {
        state.error = error instanceof SyncError ? error.kind : 'server'
      } finally {
        await refresh()
        state.syncing = false
        running = undefined
      }
    }

    function sync(): Promise<void> {
      if (!connection)
        return Promise.resolve()

      return running ??= execute(connection)
    }

    async function connect(url: string, code: string, name: string) {
      const { token } = await pairDevice(url, code, name)
      // Il server potrebbe essere nuovo: si ricollegano solo gli spazi che riconosce
      await detachSpaces($database)
      await settings.set(LAST_SYNC_KEY, null)
      await settings.set(CONNECTION_KEY, { url, token } satisfies Connection)
      await refresh()
      await sync()
    }

    /** I dati restano su questo dispositivo e sul server. */
    async function disconnect() {
      const previous = connection
      await running
      await detachSpaces($database)
      await settings.set(CONNECTION_KEY, null)
      state.error = null
      await refresh()

      // Se il server non è raggiungibile il dispositivo si può comunque revocare da lì
      if (previous)
        await unpairDevice(previous.url, previous.token).catch(() => {})
    }

    await refresh()

    // Dopo una modifica aspetta un momento, così più modifiche vicine partono insieme
    const syncSoon = useDebounceFn(sync, 2000)

    watch($dataVersion, useDebounceFn(async () => {
      const before = state.pending
      await refresh()

      if (state.pending > before)
        await syncSoon()
    }, 200))

    useEventListener(window, 'online', sync)
    useEventListener(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible')
        sync()
    })

    sync()

    return { provide: { sync: { state: readonly(state), sync, connect, disconnect } } }
  }
})
