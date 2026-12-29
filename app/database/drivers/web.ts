import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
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
    save: data => new Promise((resolve, reject) => {
      const revision = crypto.randomUUID()
      const transaction = idb.transaction(STORE, 'readwrite')
      transaction.objectStore(STORE).put(data, 'data')
      transaction.objectStore(STORE).put(revision, 'revision')
      transaction.oncomplete = () => resolve(revision)
      transaction.onabort = () => reject(transaction.error)
    }),
    lock: async work => await navigator.locks.request(`database:${name}`, work)
  }
}

export async function openWeb(name: string): Promise<SqlConnection> {
  const [sql, storage] = await Promise.all([
    initSqlJs({ locateFile: () => wasmUrl }),
    createIndexedDbStorage(name)
  ])

  return openSqlJs(sql, storage)
}
