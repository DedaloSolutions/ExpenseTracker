<script setup lang="ts">
/** Spese previste dello spazio aperto, dalla scadenza più vicina. */
const COLLAPSED = 5

const { t } = useI18n()
const { planned } = useRepositories()
const { current } = useSpaces()
const { find } = await useCategories()
const format = useFormat()
const today = useToday()

const spaceId = computed(() => current.value.id)
const { data } = await useLiveData('planned', () => planned.list(spaceId.value), [spaceId])

const list = computed(() => data.value ?? [])
const showAll = ref(false)
// Quelle da confermare si vedono sempre
const visible = computed(() => list.value.filter(({ dueDate }, index) => showAll.value || index < COLLAPSED || dueDate <= today.value))

const isEditing = ref(false)
const isPaying = ref(false)
const selected = shallowRef<PlannedExpense | null>(null)

function edit(item: PlannedExpense | null) {
  selected.value = item
  isEditing.value = true
}

function pay(item: PlannedExpense) {
  selected.value = item
  isPaying.value = true
}

const describe = ({ dueDate, repeatMonths }: PlannedExpense) =>
  [dueDate === today.value ? t('planned.today') : format.shortDay(dueDate, today.value), repeatMonths > 0 ? repeatLabel(t, repeatMonths) : ''].filter(Boolean).join(' · ')
</script>

<template>
  <AppPanel :title="$t('planned.title')">
    <template
      v-if="list.length > 0"
      #actions
    >
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="ghost"
        :label="$t('planned.add')"
        @click="edit(null)"
      />
    </template>

    <template v-if="list.length > 0">
      <TransitionGroup
        tag="ul"
        name="row"
        class="relative"
      >
        <li
          v-for="item in visible"
          :key="item.id"
          class="flex items-center gap-1"
        >
          <button
            type="button"
            class="-ml-2 flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl p-2 text-left outline-primary transition-colors hover:bg-elevated/60 focus-visible:outline-2"
            @click="edit(item)"
          >
            <CategoryIcon
              :color="find(item.categoryId)?.color"
              :icon="find(item.categoryId)?.icon"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium text-highlighted">{{ item.name }}</span>
              <span
                v-if="item.dueDate < today"
                class="block text-sm font-medium text-error"
              >{{ $t('planned.overdue', { date: format.shortDay(item.dueDate, today) }) }}</span>
              <span
                v-else
                class="block text-sm text-muted"
              >{{ describe(item) }}</span>
            </span>
            <span class="amount shrink-0 text-right">
              <span class="block font-semibold text-highlighted">{{ format.money(item.amountCents) }}</span>
              <span
                v-if="monthlyShare(item, today) > 0 && monthlyShare(item, today) < item.amountCents"
                class="block text-sm text-muted"
              >{{ $t('planned.perMonth', { amount: format.roundMoney(monthlyShare(item, today)) }) }}</span>
            </span>
          </button>
          <UButton
            icon="i-lucide-check"
            :color="item.dueDate <= today ? 'primary' : 'neutral'"
            :variant="item.dueDate <= today ? 'solid' : 'soft'"
            size="lg"
            :aria-label="$t('planned.payNamed', { name: item.name })"
            @click="pay(item)"
          />
        </li>
      </TransitionGroup>

      <UButton
        v-if="visible.length < list.length"
        color="neutral"
        variant="ghost"
        class="mt-2"
        :label="$t('planned.showAll', { count: list.length })"
        @click="showAll = true"
      />

      <dl class="mt-4 space-y-2 border-t border-default pt-4 text-sm">
        <div class="flex justify-between gap-3">
          <dt class="text-muted">
            {{ $t('planned.year') }}
          </dt>
          <dd class="amount font-semibold text-highlighted">
            {{ format.roundMoney(yearlyTotal(list, today)) }}
          </dd>
        </div>
      </dl>
    </template>

    <UEmpty
      v-else
      variant="naked"
      icon="i-lucide-calendar-clock"
      :title="$t('planned.empty')"
      :description="$t('planned.emptyHint')"
      :actions="[{ label: $t('planned.add'), icon: 'i-lucide-plus', size: 'lg', onClick: () => edit(null) }]"
    />

    <PlannedDialog
      v-model:open="isEditing"
      :planned="selected"
    />
    <PayDialog
      v-model:open="isPaying"
      :planned="selected"
    />
  </AppPanel>
</template>
