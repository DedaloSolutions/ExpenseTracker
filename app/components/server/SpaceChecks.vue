<script setup lang="ts">
/** Scelta di uno o più spazi. */
defineProps<{ legend: string, hideLegend?: boolean, disabled?: boolean }>()
const model = defineModel<string[]>({ required: true })
const { spaces } = useAdmin()

function toggle(id: string, isChecked: boolean) {
  model.value = isChecked ? [...model.value, id] : model.value.filter(item => item !== id)
}
</script>

<template>
  <fieldset>
    <legend :class="hideLegend ? 'sr-only' : 'mb-2 text-sm font-medium'">
      {{ legend }}
    </legend>
    <div class="flex flex-wrap gap-x-5 gap-y-1">
      <UCheckbox
        v-for="space in spaces"
        :key="space.id"
        :model-value="model.includes(space.id)"
        :label="space.name"
        :disabled="disabled"
        size="xl"
        class="py-1.5"
        @update:model-value="toggle(space.id, $event === true)"
      />
    </div>
  </fieldset>
</template>
