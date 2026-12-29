<script setup lang="ts">
/** Mese o anno in corso, con le frecce per spostarsi di uno e un elenco per saltare più lontano. */
const { unit = 'month' } = defineProps<{ unit?: 'month' | 'year' }>()
const month = defineModel<Month>({ required: true })

const YEARS_PER_PAGE = 12

const format = useFormat()
const today = useToday()

const isOpen = ref(false)
/** Anno mostrato nell'elenco, oppure primo anno della pagina */
const page = ref(0)

const label = computed(() => unit === 'month' ? format.month(month.value) : String(month.value.year))
const current = computed(() => monthOf(today.value))

const pageLabel = computed(() => unit === 'month' ? String(page.value) : `${page.value} – ${page.value + YEARS_PER_PAGE - 1}`)

const options = computed(() => unit === 'month'
  ? Array.from({ length: 12 }, (_, index) => {
      const value = { year: page.value, month: index + 1 }
      return { value, label: format.monthName(value, 'short'), fullLabel: format.month(value) }
    })
  : Array.from({ length: YEARS_PER_PAGE }, (_, index) => {
      const year = page.value + index
      return { value: { year, month: month.value.month }, label: String(year), fullLabel: String(year) }
    }))

const isSame = (a: Month, b: Month) => a.year === b.year && (unit === 'year' || a.month === b.month)

function open() {
  // L'anno scelto sta verso la fine della pagina, perché di solito si torna indietro
  page.value = unit === 'month' ? month.value.year : month.value.year - YEARS_PER_PAGE + 3
  isOpen.value = true
}

function choose(value: Month) {
  month.value = value
  isOpen.value = false
}

const step = (amount: number) => month.value = addMonths(month.value, unit === 'month' ? amount : amount * 12)
const turnPage = (direction: number) => page.value += direction * (unit === 'month' ? 1 : YEARS_PER_PAGE)
</script>

<template>
  <div class="flex items-center justify-between gap-2">
    <UButton
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="ghost"
      size="xl"
      :aria-label="$t(unit === 'month' ? 'period.previousMonth' : 'period.previousYear')"
      @click="step(-1)"
    />
    <h2 aria-live="polite">
      <UButton
        color="neutral"
        variant="ghost"
        size="xl"
        trailing-icon="i-lucide-chevron-down"
        aria-haspopup="dialog"
        class="font-semibold text-highlighted"
        @click="open"
      >
        <span class="first-letter:uppercase">{{ label }}</span>
      </UButton>
    </h2>
    <UButton
      icon="i-lucide-chevron-right"
      color="neutral"
      variant="ghost"
      size="xl"
      :aria-label="$t(unit === 'month' ? 'period.nextMonth' : 'period.nextYear')"
      @click="step(1)"
    />

    <AppDialog
      v-model:open="isOpen"
      :title="$t(unit === 'month' ? 'period.chooseMonth' : 'period.chooseYear')"
    >
      <div class="mb-3 flex items-center justify-between">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="soft"
          size="xl"
          :aria-label="$t(unit === 'month' ? 'period.previousYear' : 'period.previousYears')"
          @click="turnPage(-1)"
        />
        <p
          aria-live="polite"
          class="amount text-lg font-bold text-highlighted"
        >
          {{ pageLabel }}
        </p>
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="soft"
          size="xl"
          :aria-label="$t(unit === 'month' ? 'period.nextYear' : 'period.nextYears')"
          @click="turnPage(1)"
        />
      </div>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
        <UButton
          v-for="option in options"
          :key="option.fullLabel"
          block
          size="xl"
          :color="isSame(option.value, month) ? 'primary' : 'neutral'"
          :variant="isSame(option.value, month) ? 'solid' : 'ghost'"
          :aria-label="option.fullLabel"
          :aria-pressed="isSame(option.value, month)"
          class="capitalize"
          :class="{ 'font-extrabold underline underline-offset-4': isSame(option.value, current) }"
          @click="choose(option.value)"
        >
          {{ option.label }}
        </UButton>
      </div>
      <template #footer>
        <UButton
          color="neutral"
          variant="soft"
          size="lg"
          :label="$t(unit === 'month' ? 'period.thisMonth' : 'period.thisYear')"
          @click="choose(current)"
        />
      </template>
    </AppDialog>
  </div>
</template>
