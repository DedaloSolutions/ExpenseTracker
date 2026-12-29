<script setup lang="ts">
const { month, totals, today } = defineProps<{
  month: Month
  totals: DailyTotal[]
  today: string
}>()

/** Giorno selezionato: un secondo tocco lo deseleziona. */
const selected = defineModel<string | null>({ required: true })

const format = useFormat()

// Il 2 gennaio 2023 era un lunedì
const weekdays = computed(() => Array.from({ length: 7 }, (_, index) => format.weekday(`2023-01-0${index + 2}`)))

const days = computed(() => {
  const byDate = new Map(totals.map(({ date, totalCents }) => [date, totalCents]))
  const maximum = Math.max(0, ...byDate.values())

  return monthDays(month).map((date) => {
    const cents = byDate.get(date) ?? 0
    return { date, cents, level: heatLevel(cents, maximum) }
  })
})

const levels = [
  'text-default hover:bg-elevated',
  'bg-primary/10 text-highlighted',
  'bg-primary/25 text-highlighted',
  'bg-primary/40 text-highlighted',
  'bg-primary text-inverted'
]
</script>

<template>
  <div class="grid grid-cols-7 gap-1 md:gap-1.5">
    <div
      v-for="weekday in weekdays"
      :key="weekday"
      class="pb-1 text-center text-xs font-medium text-muted"
      aria-hidden="true"
    >
      {{ weekday }}
    </div>

    <button
      v-for="({ date, cents, level }, index) in days"
      :key="date"
      type="button"
      :style="index === 0 ? { gridColumnStart: leadingDays(month) + 1 } : undefined"
      :aria-pressed="selected === date"
      :aria-current="date === today ? 'date' : undefined"
      :aria-label="`${format.day(date)}, ${format.money(cents)}`"
      class="amount flex aspect-square min-h-10 w-full cursor-pointer flex-col items-center justify-center rounded-lg text-sm outline-offset-2 outline-primary transition-colors focus-visible:outline-2
        aria-[current=date]:font-extrabold aria-[current=date]:underline aria-[current=date]:underline-offset-4 aria-pressed:outline-2"
      :class="levels[level]"
      @click="selected = selected === date ? null : date"
    >
      {{ Number(date.slice(8)) }}
    </button>
  </div>
</template>
