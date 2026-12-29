<script setup lang="ts">
export interface TrendBar {
  key: string
  label: string
  fullLabel: string
  cents: number
}

const { bars, selected } = defineProps<{ bars: TrendBar[], selected?: string }>()
defineEmits<{ select: [key: string] }>()

const format = useFormat()
const maximum = computed(() => Math.max(1, ...bars.map(({ cents }) => cents)))

// Al passaggio del mouse o con la tastiera, altrimenti il mese scelto o l'ultimo con spese
const hovered = ref<string | null>(null)
const highlighted = computed(() =>
  bars.find(({ key }) => key === (hovered.value ?? selected)) ?? bars.findLast(({ cents }) => cents > 0) ?? bars.at(-1)!)
</script>

<template>
  <div>
    <p
      class="mb-4 flex items-baseline gap-2"
      aria-hidden="true"
    >
      <span class="amount text-xl font-bold text-highlighted">{{ format.money(highlighted.cents) }}</span>
      <span class="text-sm text-muted">{{ highlighted.fullLabel }}</span>
    </p>

    <div class="relative">
      <div
        aria-hidden="true"
        class="amount absolute inset-x-0 top-0 border-t border-dashed border-default pt-0.5 text-right text-xs text-dimmed"
      >
        {{ format.roundMoney(maximum) }}
      </div>

      <div
        class="flex h-48 items-stretch border-b border-default pt-5"
        @mouseleave="hovered = null"
      >
        <button
          v-for="bar in bars"
          :key="bar.key"
          type="button"
          class="group flex min-w-0 flex-1 cursor-pointer items-end justify-center rounded-t px-px outline-primary focus-visible:outline-2"
          :aria-label="`${bar.fullLabel}, ${format.money(bar.cents)}`"
          :aria-current="bar.key === selected || undefined"
          @mouseenter="hovered = bar.key"
          @focus="hovered = bar.key"
          @blur="hovered = null"
          @click="$emit('select', bar.key)"
        >
          <span
            class="w-full max-w-6 rounded-t transition-[height,background-color] duration-300 group-hover:bg-primary"
            :class="selected === undefined || bar.key === selected ? 'bg-primary' : 'bg-primary/35'"
            :style="{ height: bar.cents > 0 ? `max(3px, ${bar.cents / maximum * 100}%)` : '0' }"
          />
        </button>
      </div>
    </div>

    <div
      aria-hidden="true"
      class="mt-2 flex text-center text-xs text-muted"
    >
      <span
        v-for="bar in bars"
        :key="bar.key"
        class="min-w-0 flex-1"
      >{{ bar.label }}</span>
    </div>

    <details class="mt-4 text-sm">
      <summary class="cursor-pointer text-muted outline-primary focus-visible:outline-2">
        {{ $t('overview.table') }}
      </summary>
      <table class="mt-2 w-full">
        <tbody>
          <tr
            v-for="bar in bars"
            :key="bar.key"
            class="border-b border-muted"
          >
            <th
              scope="row"
              class="py-1.5 text-left font-normal first-letter:uppercase"
            >
              {{ bar.fullLabel }}
            </th>
            <td class="amount text-right">
              {{ format.money(bar.cents) }}
            </td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>
