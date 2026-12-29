import type { ComputedRef, Ref } from 'vue'

const CURRENT_SPACE_KEY = 'space.current'

/** Spazi disponibili e spazio aperto, già pronti quando si mostra la prima pagina. */
export default defineNuxtPlugin({
  name: 'spaces',
  dependsOn: ['database'],
  async setup({ $dataVersion, $repositories: { settings, spaces } }) {
    // Tipi espliciti: ricavarli da un altro plugin sarebbe un riferimento circolare
    const list: Ref<Space[]> = shallowRef(await spaces.list())
    const chosenId = ref(await settings.get(CURRENT_SPACE_KEY) as string | undefined)

    // Lo spazio aperto può sparire, ad esempio se il server toglie l'accesso: ce n'è sempre almeno uno
    const current: ComputedRef<Space> = computed(() => list.value.find(({ id }) => id === chosenId.value) ?? list.value[0]!)

    watch($dataVersion, async () => {
      const latest = await spaces.list()

      // Se non cambia nulla le pagine non devono ricaricarsi
      if (JSON.stringify(latest) !== JSON.stringify(list.value))
        list.value = latest
    })

    async function select(id: string): Promise<void> {
      chosenId.value = id
      await settings.set(CURRENT_SPACE_KEY, id)
    }

    return { provide: { spaces: { list, current, select } } }
  }
})
