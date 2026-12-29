/** Finestra di inserimento rapido, apribile da qualsiasi pagina. */
export function useQuickAdd() {
  const isOpen = useState('quick-add-open', () => false)
  const date = useState<string | null>('quick-add-date', () => null)
  const ignoreDate = useState('quick-add-ignore-date', () => false)
  const placeId = useState<string | null>('quick-add-place', () => null)
  const spaceId = useState<string | null>('quick-add-space', () => null)

  function show({ forToday, place = null, space = null }: { forToday: boolean, place?: string | null, space?: string | null }) {
    ignoreDate.value = forToday
    placeId.value = place
    spaceId.value = space
    isOpen.value = true
  }

  return {
    isOpen,
    /** Giorno proposto: se assente si usa oggi */
    date,
    suggestedDate: computed(() => ignoreDate.value ? null : date.value),
    /** Luogo del promemoria da cui è stata aperta */
    placeId,
    /** Spazio proposto: se assente si usa quello aperto */
    spaceId,
    open: () => show({ forToday: false }),
    /** Dal widget: conta il momento, non il giorno rimasto selezionato nel calendario */
    openForToday: (space: string | null) => show({ forToday: true, space }),
    openForPlace: (place: string) => show({ forToday: true, place })
  }
}
