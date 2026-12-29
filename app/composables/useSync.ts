import { useIntervalFn, useNow } from '@vueuse/core'

export function useSync() {
  const { $sync } = useNuxtApp()
  const { t } = useI18n()
  const { language } = useFormat()
  const now = useNow({ scheduler: update => useIntervalFn(update, 15_000) })

  function relativeTime(time: number) {
    const minutes = Math.round((time - now.value.getTime()) / 60_000)
    const format = new Intl.RelativeTimeFormat(language.value, { numeric: 'auto' })

    if (minutes > -1)
      return t('sync.justNow')
    if (minutes > -60)
      return format.format(minutes, 'minute')
    if (minutes > -1440)
      return format.format(Math.round(minutes / 60), 'hour')
    return format.format(Math.round(minutes / 1440), 'day')
  }

  return {
    ...$sync,

    status: computed(() => {
      const { syncing, error, pending, lastAt } = $sync.state

      if (syncing)
        return { icon: 'i-lucide-refresh-cw', text: t('sync.syncing') }

      // Essere offline è normale: non è un errore da segnalare in rosso
      if (error && error !== 'offline')
        return { icon: 'i-lucide-cloud-alert', text: t(`sync.errors.${error}`), isError: true }

      if (pending > 0)
        return { icon: error ? 'i-lucide-cloud-off' : 'i-lucide-cloud-upload', text: t('sync.pending', pending) }

      const last = lastAt ? t('sync.synced', { time: relativeTime(lastAt) }) : t('sync.never')
      return { icon: error ? 'i-lucide-cloud-off' : 'i-lucide-cloud-check', text: last }
    })
  }
}
