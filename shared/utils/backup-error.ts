import type { SyncTable } from './sync'

export type BackupErrorKind = 'unreadable' | 'unknown' | 'newer' | 'invalid'

/** Il file non può essere importato: `position` è la riga difettosa, contando da 1. */
export class BackupError extends Error {
  constructor(readonly kind: BackupErrorKind, readonly table?: SyncTable, readonly position?: number) {
    super(`Backup error: ${kind} ${table ?? ''} ${position ?? ''}`)
  }
}

/** Ciò che la conversione dalla vecchia app ha dovuto aggiustare. */
export interface BackupNotes {
  withoutAmount: number
  rounded: number
  withoutCategory: number
}
