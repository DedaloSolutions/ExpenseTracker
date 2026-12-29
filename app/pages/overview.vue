<script setup lang="ts">
const { t } = useI18n()
const { expenses, planned } = useRepositories()
const format = useFormat()
const today = useToday()
const { find } = await useCategories()
const { current } = useSpaces()

const mode = ref<'month' | 'year'>('month')
const month = ref(monthOf(today.value))

const range = computed(() => ({
  spaceId: current.value.id,
  ...(mode.value === 'month'
    ? monthRange(month.value.year, month.value.month)
    : { from: `${month.value.year}-01-01`, to: `${month.value.year}-12-31` })
}))

// Fino a dodici mesi prima, per l'andamento e i confronti
const history = computed(() => ({ ...range.value, from: `${month.value.year - 1}-01-01` }))

const [{ data: daily }, { data: byCategory }, { data: upcoming }] = await Promise.all([
  useLiveData('overview-days', () => expenses.totalsByDay(history.value), [history]),
  useLiveData('overview-categories', () => expenses.totalsByCategory(range.value), [range]),
  useLiveData('planned', () => planned.list(current.value.id), [() => current.value.id])
])

const total = computed(() => (byCategory.value ?? []).reduce((sum, { totalCents }) => sum + totalCents, 0))

const categoryRows = computed(() => (byCategory.value ?? []).map(({ categoryId, totalCents }) => {
  const { name, color, icon } = find(categoryId) ?? {}
  return { key: categoryId, name, color, icon, totalCents }
}))

const bars = computed(() => {
  const first = mode.value === 'month' ? addMonths(month.value, -11) : { year: month.value.year, month: 1 }
  const totals = new Map<string, number>()

  for (const { date, totalCents } of daily.value ?? [])
    totals.set(date.slice(0, 7), (totals.get(date.slice(0, 7)) ?? 0) + totalCents)

  return Array.from({ length: 12 }, (_, index) => {
    const current = addMonths(first, index)
    const key = monthKey(current)
    return { key, label: format.monthName(current, 'short').slice(0, 3), fullLabel: format.month(current), cents: totals.get(key) ?? 0 }
  })
})

const insights = computed(() => {
  const list: Array<{ icon: string, text: string }> = []
  const data = daily.value ?? []
  const isMonth = mode.value === 'month'
  const change = isMonth ? compareMonth(data, month.value, today.value) : compareYear(data, month.value.year, today.value)

  if (change) {
    const period = isMonth ? format.monthName(addMonths(month.value, -1)) : String(month.value.year - 1)
    const direction = change.percent === 0 ? 'same' : change.percent < 0 ? 'less' : 'more'
    list.push({
      icon: { same: 'i-lucide-equal', less: 'i-lucide-trending-down', more: 'i-lucide-trending-up' }[direction],
      text: t(`insights.${direction}${change.partial ? 'Partial' : ''}`, { percent: Math.abs(change.percent), period })
    })
  }

  const isCurrent = isMonth && monthKey(month.value) === today.value.slice(0, 7)
  const share = isCurrent ? (upcoming.value ?? []).reduce((sum, item) => sum + monthlyShare(item, today.value), 0) : 0

  if (share > 0)
    list.unshift({ icon: 'i-lucide-piggy-bank', text: t('insights.setAside', { amount: format.roundMoney(share) }) })

  const forecast = isCurrent ? forecastMonth(data, today.value) : null

  if (forecast !== null)
    list.push({ icon: 'i-lucide-telescope', text: t('insights.forecast', { amount: format.roundMoney(forecast) }) })

  const [top] = byCategory.value ?? []

  if (top && (byCategory.value ?? []).length > 1)
    list.push({
      icon: 'i-lucide-tags',
      text: t('insights.top', { category: find(top.categoryId)?.name, percent: Math.round(top.totalCents / total.value * 100) })
    })

  return list
})

const move = (amount: number) => month.value = addMonths(month.value, mode.value === 'month' ? amount : amount * 12)

function openMonth(key: string) {
  month.value = monthOf(`${key}-01`)
  mode.value = 'month'
}
</script>

<template>
  <div>
    <PageHeader
      :title="$t('nav.overview')"
      spaced
    />

    <div class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6">
      <section
        :aria-label="$t('overview.total')"
        class="rounded-2xl border border-default bg-default p-4 md:p-6"
      >
        <ChoiceGroup
          v-model="mode"
          :legend="$t('overview.period')"
          hide-legend
          :options="[{ value: 'month', label: $t('overview.month') }, { value: 'year', label: $t('overview.year') }]"
        />
        <PeriodPicker
          v-model="month"
          class="mt-3"
          :unit="mode"
        />
        <SwipeArea
          :content-key="mode === 'month' ? monthKey(month) : String(month.year)"
          @previous="move(-1)"
          @next="move(1)"
        >
          <AnimatedAmount
            :cents="total"
            class="my-4 block text-center text-5xl font-bold text-highlighted"
          />
          <ul
            v-if="insights.length > 0"
            class="space-y-3 border-t border-default pt-4"
          >
            <li
              v-for="{ icon, text } in insights"
              :key="text"
              class="flex gap-3"
            >
              <UIcon
                :name="icon"
                class="mt-0.5 size-5 shrink-0 text-primary"
              />
              {{ text }}
            </li>
          </ul>
        </SwipeArea>
      </section>

      <AppPanel :title="$t('overview.trend')">
        <TrendChart
          :bars="bars"
          :selected="mode === 'month' ? monthKey(month) : undefined"
          @select="openMonth"
        />
      </AppPanel>

      <AppPanel
        :title="$t('overview.byCategory')"
      >
        <BreakdownList
          v-if="categoryRows.length > 0"
          :rows="categoryRows"
        />
        <UEmpty
          v-else
          variant="naked"
          icon="i-lucide-chart-pie"
          :title="$t('overview.empty')"
        />
      </AppPanel>

      <PlannedPanel id="planned" />
    </div>
  </div>
</template>
