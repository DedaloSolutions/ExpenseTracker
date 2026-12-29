import { Capacitor } from '@capacitor/core'
import { useDebounceFn } from '@vueuse/core'

/** Tiene aggiornato il widget di Android e apre l'inserimento rapido dal suo pulsante. */
export default defineNuxtPlugin({
  name: 'widget',
  dependsOn: ['database', 'preferences', 'spaces'],
  async setup({ $dataVersion, $i18n, $repositories: { expenses, settings }, $spaces }) {
    if (Capacitor.getPlatform() !== 'android')
      return

    /** Se quello scelto non c'è più si torna al primo. */
    async function findSpace() {
      const id = await settings.get(WIDGET_SPACE_KEY)
      return $spaces.list.value.find(space => space.id === id) ?? $spaces.list.value[0]!
    }

    async function update() {
      const space = await findSpace()
      const [totals, hideAmounts] = await Promise.all([
        // Anche le spese con data futura: serviranno quando arriverà quel giorno
        expenses.totalsByDay({ spaceId: space.id, from: `${toIsoDate(new Date()).slice(0, 7)}-01`, to: '9999-12-31' }),
        settings.get(HIDE_AMOUNTS_KEY)
      ])

      await Widget.update({
        days: Object.fromEntries(totals.map(({ date, totalCents }) => [date, totalCents])),
        language: $i18n.localeProperties.value.language!,
        hideAmounts: hideAmounts === true,
        // Con un solo spazio il nome non direbbe nulla
        space: $spaces.list.value.length > 1 ? space.name || $i18n.t('spaces.personal') : ''
      })
    }

    // Il widget è un extra: un suo errore non deve disturbare l'app
    const refresh = () => update().catch(error => console.error('Widget', error))

    // Attesa breve, perché subito dopo aver salvato si può chiudere l'app
    watch([$dataVersion, $spaces.list, $i18n.locale], useDebounceFn(refresh, 50))
    refresh()

    const { openForToday } = useQuickAdd()
    await Widget.addListener('addExpense', async () => openForToday((await findSpace()).id))
  }
})
