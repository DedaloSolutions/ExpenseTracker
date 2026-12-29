/**
 * Categorie attive e ricerca per ID, che comprende quelle eliminate ma ancora usate da vecchie spese.
 * @param spaceId Spazio delle categorie attive, se diverso da quello aperto
 */
export async function useCategories(spaceId?: MaybeRefOrGetter<string>) {
  const { categories, expenses } = useRepositories()
  const { current } = useSpaces()
  const [{ data }, { data: counts }] = await Promise.all([
    useLiveData('categories', () => categories.list({ includeDeleted: true })),
    useLiveData('category-usage', () => expenses.recentUsage())
  ])

  const all = computed(() => data.value ?? [])
  const byId = computed(() => new Map(all.value.map(category => [category.id, category])))

  return {
    /** Spese recenti per categoria */
    usage: computed(() => new Map(counts.value?.map(({ categoryId, count }) => [categoryId, count]))),
    active: computed(() => {
      const space = toValue(spaceId) ?? current.value.id
      return all.value.filter(({ deletedAt, spaceId: owner }) => deletedAt === null && owner === space)
    }),
    find: (id: string): Category | undefined => byId.value.get(id)
  }
}
