import { Capacitor } from '@capacitor/core'
import { useDebounceFn, useEventListener } from '@vueuse/core'

/** Tiene aggiornati i luoghi sorvegliati da Android e risponde alle azioni dei promemoria. */
export default defineNuxtPlugin({
  name: 'places',
  dependsOn: ['database', 'preferences'],
  async setup({ $dataVersion, $i18n, $repositories: { places } }) {
    if (Capacitor.getPlatform() !== 'android')
      return

    const { hasReminders } = usePlaces()
    const { openForPlace } = useQuickAdd()

    async function update() {
      const { ids } = await PlacesNative.takeIgnored()

      for (const id of ids)
        await places.update(id, { ignored: true })

      await PlacesNative.setReminders({
        places: await hasReminders() ? await places.forReminders() : [],
        language: $i18n.localeProperties.value.language!
      })
    }

    const refresh = () => update().catch(error => console.error('Places', error))

    watch([$dataVersion, $i18n.locale], useDebounceFn(refresh, 1000))
    // Un luogo può essere stato ignorato dalla notifica mentre l'app era in secondo piano
    useEventListener(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible')
        refresh()
    })
    refresh()

    await PlacesNative.addListener('openReminder', ({ placeId }) => openForPlace(placeId))
  }
})
