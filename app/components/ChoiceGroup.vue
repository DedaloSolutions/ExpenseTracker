<script setup lang="ts" generic="T extends string">
/** Scelta singola con radio nativi: tastiera e screen reader funzionano senza codice aggiuntivo. */
defineProps<{
  legend: string
  hideLegend?: boolean
  options: Array<{ value: T, label: string, icon?: string }>
}>()

const model = defineModel<T>({ required: true })
const name = useId()
</script>

<template>
  <fieldset>
    <legend :class="hideLegend ? 'sr-only' : 'mb-3 text-sm font-medium text-muted'">
      {{ legend }}
    </legend>
    <div class="flex gap-1 rounded-xl bg-elevated p-1">
      <label
        v-for="option in options"
        :key="option.value"
        class="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-muted outline-primary transition-colors
          has-checked:bg-default has-checked:text-highlighted has-checked:shadow-xs has-focus-visible:outline-2"
      >
        <input
          v-model="model"
          type="radio"
          :name="name"
          :value="option.value"
          class="sr-only"
        >
        <UIcon
          v-if="option.icon"
          :name="option.icon"
          class="size-4"
        />
        {{ option.label }}
      </label>
    </div>
  </fieldset>
</template>
