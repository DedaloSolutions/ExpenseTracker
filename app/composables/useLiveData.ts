/** Dati del database, riletti a ogni modifica locale, di un'altra scheda o della sincronizzazione. */
export function useLiveData<T>(key: string, load: () => Promise<T>, sources: MaybeRefOrGetter<unknown>[] = []) {
  const { $dataVersion } = useNuxtApp()

  return useAsyncData(key, load, {
    watch: [$dataVersion, ...sources.map(source => () => toValue(source))],
    deep: false
  })
}
