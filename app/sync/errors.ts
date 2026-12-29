export type SyncErrorKind = 'offline' | 'unauthorized' | 'forbidden' | 'incompatible' | 'invalidCode' | 'tooManyAttempts' | 'server'

export class SyncError extends Error {
  constructor(readonly kind: SyncErrorKind) {
    super(`Sync failed: ${kind}`)
  }
}
