/** Spazi di questo dispositivo. Senza un server ce n'è uno solo, e l'app non ne parla mai. */
export function useSpaces() {
  const { $spaces: { list, current, select } } = useNuxtApp()
  const { t } = useI18n()

  const nameOf = (space: Pick<Space, 'name'>) => space.name || t('spaces.personal')
  /** Quelli in cui ha senso inserire nuove spese. */
  const usable = computed(() => list.value.filter(({ isRevoked }) => !isRevoked))

  return {
    list,
    current,
    select,
    usable,
    nameOf,
    hasMany: computed(() => list.value.length > 1),
    options: computed(() => list.value.map(space => ({ value: space.id, label: nameOf(space), icon: `i-lucide-${space.icon}` }))),
    find: (id: string) => list.value.find(space => space.id === id)
  }
}
