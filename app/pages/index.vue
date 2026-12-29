<script setup lang="ts">
const { expenses } = useRepositories()
const { current } = useSpaces()
const { date: quickAddDate } = useQuickAdd()
const today = useToday()

const month = ref(monthOf(today.value))
const selectedDay = ref<string | null>(null)
const selectedId = ref<string | null>(null)
const range = computed(() => ({ spaceId: current.value.id, ...monthRange(month.value.year, month.value.month) }))

const [{ data: list }, { data: totals }, { data: selected }] = await Promise.all([
  useLiveData('expenses-month', () => expenses.list(range.value), [range]),
  useLiveData('expenses-days', () => expenses.totalsByDay(range.value), [range]),
  useLiveData('expense-selected', async () => selectedId.value ? expenses.get(selectedId.value) : null, [selectedId])
])

const isMobile = useIsMobile()
const isDetailOpen = computed({ get: () => selectedId.value !== null, set: open => !open && select(null) })

/** Spesa mostrata nel dettaglio: quella dell'elenco basta finché non arriva la lettura dal database. */
const detail = shallowRef<Expense | null>(null)
watch([selectedId, selected, list], ([id]) => {
  // Su mobile resta visibile mentre il pannello si chiude
  if (id !== null || !isMobile.value)
    detail.value = id === null ? null : selected.value?.id === id ? selected.value : list.value?.find(expense => expense.id === id) ?? null
}, { flush: 'sync' })

const total = computed(() => (totals.value ?? []).reduce((sum, { totalCents }) => sum + totalCents, 0))
const visible = computed(() => (list.value ?? []).filter(({ date }) => !selectedDay.value || date === selectedDay.value))

// L'inserimento rapido propone il giorno selezionato
watch(selectedDay, day => quickAddDate.value = day)
onUnmounted(() => quickAddDate.value = null)

// Il giorno selezionato appartiene al mese che si sta lasciando
watch(month, () => selectedDay.value = null)

// La spesa aperta appartiene allo spazio che si sta lasciando
watch(() => current.value.id, () => {
  selectedDay.value = null
  selectedId.value = null
  dirty.value = false
})

// Modifiche non salvate: prima di chiudere il dettaglio chiedo conferma
const dirty = ref(false)
const confirming = ref(false)
let proceed: ((discard: boolean) => void) | undefined

function confirmDiscard(): Promise<boolean> {
  if (!dirty.value)
    return Promise.resolve(true)

  confirming.value = true
  return new Promise(resolve => proceed = resolve)
}

function answer(discard: boolean) {
  confirming.value = false
  proceed?.(discard)
  proceed = undefined
}

// Chiudere la finestra senza scegliere equivale a restare
watch(confirming, open => !open && answer(false))

async function select(id: string | null) {
  if (id !== selectedId.value && await confirmDiscard()) {
    dirty.value = false
    selectedId.value = id
  }
}

useBackHandler(() => selectedId.value !== null, () => select(null))
onBeforeRouteLeave(confirmDiscard)
</script>

<template>
  <div>
    <PageHeader
      :title="$t('nav.expenses')"
      spaced
    >
      <UButton
        v-if="monthKey(month) !== today.slice(0, 7)"
        color="neutral"
        variant="soft"
        size="lg"
        :label="$t('expenses.today')"
        @click="month = monthOf(today)"
      />
    </PageHeader>

    <PlannedReminder />

    <AppPanes
      v-model:detail-open="isDetailOpen"
      :detail-title="$t('expenses.detail')"
    >
      <template #main>
        <section
          :aria-label="$t('expenses.calendar')"
          class="rounded-2xl border border-default bg-default p-4 md:p-6"
        >
          <PeriodPicker v-model="month" />
          <SwipeArea
            :content-key="monthKey(month)"
            @previous="month = addMonths(month, -1)"
            @next="month = addMonths(month, 1)"
          >
            <div class="my-4 text-center">
              <AnimatedAmount
                :cents="total"
                class="text-4xl font-bold text-highlighted"
              />
              <p class="text-sm text-muted">
                {{ $t('expenses.monthTotal') }}
              </p>
            </div>
            <HeatCalendar
              v-model="selectedDay"
              :month="month"
              :totals="totals ?? []"
              :today="today"
            />
          </SwipeArea>
        </section>
      </template>

      <template #list>
        <AppPanel :title="$t(selectedDay ? 'expenses.dayList' : 'expenses.monthList')">
          <template
            v-if="selectedDay"
            #actions
          >
            <UButton
              color="neutral"
              variant="ghost"
              :label="$t('expenses.showMonth')"
              @click="selectedDay = null"
            />
          </template>

          <ExpenseList
            v-if="visible.length > 0"
            :expenses="visible"
            :selected-id="selectedId"
            @select="select"
          />
          <UEmpty
            v-else
            variant="naked"
            icon="i-lucide-receipt"
            :title="$t('expenses.empty')"
            :description="$t('expenses.emptyHint')"
          />
        </AppPanel>
      </template>

      <template #detail>
        <ExpenseForm
          v-if="detail"
          :key="detail.id"
          v-model:dirty="dirty"
          :expense="detail"
          @saved="isMobile && (selectedId = null)"
          @removed="selectedId = null"
        />
        <UEmpty
          v-else
          variant="naked"
          icon="i-lucide-mouse-pointer-click"
          :title="$t(selectedId ? 'expenses.missing' : 'expenses.noSelection')"
        />
      </template>
    </AppPanes>

    <AppDialog
      v-model:open="confirming"
      :title="$t('expenses.discardTitle')"
      :expandable="false"
    >
      <p>{{ $t('expenses.discardDescription') }}</p>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          size="lg"
          :label="$t('expenses.keepEditing')"
          @click="answer(false)"
        />
        <UButton
          color="error"
          size="lg"
          :label="$t('expenses.discard')"
          @click="answer(true)"
        />
      </template>
    </AppDialog>
  </div>
</template>
