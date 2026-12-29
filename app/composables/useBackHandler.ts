/** Finché `active` è vero, il tasto indietro di Android richiama `close` invece di cambiare pagina. */
export function useBackHandler(active: MaybeRefOrGetter<boolean>, close: () => void) {
  watch(() => toValue(active), (isActive, _, onCleanup) => {
    if (isActive)
      onCleanup(backStack.push(close))
  }, { immediate: true })
}
