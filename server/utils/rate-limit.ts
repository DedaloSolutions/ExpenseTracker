/** Limita i tentativi falliti in una finestra di tempo. */
export function createAttemptLimiter(maximum: number, windowMs: number, now: () => number = Date.now) {
  const failures = new Map<string, number[]>()

  const recent = (key: string) => (failures.get(key) ?? []).filter(time => time > now() - windowMs)

  return {
    isBlocked: (key: string) => recent(key).length >= maximum,
    fail(key: string) {
      // Evita che la mappa cresca senza limiti
      for (const other of failures.keys())
        if (recent(other).length === 0)
          failures.delete(other)

      failures.set(key, [...recent(key), now()])
    }
  }
}
