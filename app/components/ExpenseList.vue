<script setup lang="ts">
const { expenses } = defineProps<{ expenses: Expense[], selectedId: string | null }>()
defineEmits<{ select: [id: string] }>()

const format = useFormat()
const { find } = await useCategories()

const days = computed(() => {
  const dates = [...new Set(expenses.map(({ date }) => date))].sort().reverse()

  return dates.map((date) => {
    const items = expenses.filter(expense => expense.date === date)
    return { date, items, total: items.reduce((sum, { amountCents }) => sum + amountCents, 0) }
  })
})
</script>

<template>
  <div class="space-y-5">
    <section
      v-for="{ date, items, total } in days"
      :key="date"
      :aria-label="format.day(date)"
      class="animate-[rise_200ms_ease-out]"
    >
      <h3 class="mb-1 flex justify-between gap-4 text-sm font-medium text-muted">
        <span class="first-letter:uppercase">{{ format.day(date) }}</span>
        <span class="amount">{{ format.money(total) }}</span>
      </h3>

      <TransitionGroup
        tag="ul"
        name="row"
        class="relative"
      >
        <li
          v-for="expense in items"
          :key="expense.id"
        >
          <button
            type="button"
            :aria-current="expense.id === selectedId || undefined"
            class="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-xl p-2 text-left outline-primary transition-colors hover:bg-elevated/60 focus-visible:outline-2 aria-[current=true]:bg-primary/10"
            @click="$emit('select', expense.id)"
          >
            <CategoryIcon
              :color="find(expense.categoryId)?.color"
              :icon="find(expense.categoryId)?.icon"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium text-highlighted">{{ find(expense.categoryId)?.name }}</span>
              <span
                v-if="expense.note"
                class="block truncate text-sm text-muted"
              >{{ expense.note }}</span>
            </span>
            <span class="amount shrink-0 font-semibold text-highlighted">{{ format.money(expense.amountCents) }}</span>
          </button>
        </li>
      </TransitionGroup>
    </section>
  </div>
</template>
