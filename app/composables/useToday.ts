import { useIntervalFn, useNow } from '@vueuse/core'

/** Giorno corrente, che si aggiorna anche se l'app resta aperta oltre la mezzanotte. */
export function useToday() {
  const now = useNow({ scheduler: update => useIntervalFn(update, 30_000) })
  return computed(() => toIsoDate(now.value))
}
