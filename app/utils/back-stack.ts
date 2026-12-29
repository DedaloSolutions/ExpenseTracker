type BackHandler = () => void

/** Pila di ciò che il tasto indietro deve chiudere, dal più recente. */
export function createBackStack() {
  const handlers: BackHandler[] = []

  return {
    /** @returns La funzione che rimuove il gestore */
    push(handler: BackHandler) {
      const entry = () => handler()
      handlers.push(entry)

      return () => {
        const index = handlers.indexOf(entry)

        if (index !== -1)
          handlers.splice(index, 1)
      }
    },

    /** @returns False se non c'era nulla da chiudere */
    handle(): boolean {
      const handler = handlers.at(-1)
      handler?.()
      return handler !== undefined
    }
  }
}

export const backStack = createBackStack()
