import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { createId } from '#shared/utils/create-id'
import type { SqlConnection } from '../database'
import { openSqlJs, type DatabaseStorage } from './sqljs'

const STORE = 'files'

function request<T>(source: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    source.onsuccess = () => resolve(source.result)
    source.onerror = () => reject(source.error)
  })
}

async function createIndexedDbStorage(name: string): Promise<DatabaseStorage> {
  const opening = indexedDB.open(name, 1)
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE)
  const idb = await request(opening)

  const read = <T>(key: string) =>
    request<T | undefined>(idb.transaction(STORE).objectStore(STORE).get(key))

  return {
    revision: () => read<string>('revision'),
    load: () => read<Uint8Array>('data'),
    save: (data, previous) => new Promise((resolve, reject) => {
      const revision = createId()
      const transaction = idb.transaction(STORE, 'readwrite')
      const store = transaction.objectStore(STORE)
      const saved = store.get('revision')
      saved.onsuccess = () => {
        if (saved.result !== previous) {
          transaction.abort()
          return
        }

        store.put(data, 'data')
        store.put(revision, 'revision')
      }
      transaction.oncomplete = () => resolve(revision)
      transaction.onabort = () => reject(transaction.error ?? new Error('Database changed by another tab'))
    }),
    // Nelle pagine HTTP `navigator.locks` non esiste: resta il controllo della revisione in `save`
    lock: async work => navigator.locks ? await navigator.locks.request(`database:${name}`, work) : await work()
  }
}

export async function openWeb(name: string): Promise<SqlConnection> {
  const [sql, storage] = await Promise.all([
    initSqlJs({ locateFile: () => wasmUrl }),
    createIndexedDbStorage(name)
  ])

  return openSqlJs(sql, storage)
}
