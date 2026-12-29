<script setup lang="ts">
export interface BreakdownRow {
  key: string
  name?: string
  color?: string
  icon?: string
  totalCents: number
}

const { rows } = defineProps<{ rows: BreakdownRow[] }>()

const format = useFormat()
const sum = computed(() => rows.reduce((result, { totalCents }) => result + totalCents, 0))
const share = (cents: number) => sum.value > 0 ? cents / sum.value : 0
const percent = (value: number) => new Intl.NumberFormat(format.language.value, { style: 'percent' }).format(value)
</script>

<template>
  <!-- Nome, icona e valori sono sempre scritti: il colore non è mai l'unico indizio -->
  <ul class="space-y-4">
    <li
      v-for="{ key, name, color, icon, totalCents } in rows"
      :key="key"
      class="flex items-center gap-3"
    >
      <CategoryIcon
        :color="color"
        :icon="icon"
      />
      <div class="min-w-0 flex-1">
        <div class="flex justify-between gap-3 text-sm">
          <span class="truncate font-medium text-highlighted">{{ name }}</span>
          <span class="amount shrink-0"><span class="mr-2 text-muted">{{ percent(share(totalCents)) }}</span><span class="font-semibold text-highlighted">{{ format.money(totalCents) }}</span></span>
        </div>
        <div
          class="mt-1.5 h-2 rounded-r bg-elevated"
          aria-hidden="true"
        >
          <div
            class="h-full rounded-r transition-[width] duration-300"
            :style="{ width: `${share(totalCents) * 100}%`, backgroundColor: `var(--color-${color ?? 'slate'}-500)` }"
          />
        </div>
      </div>
    </li>
  </ul>
</template>
