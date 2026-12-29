<script setup lang="ts">
const model = defineModel<Accent>({ required: true })
const name = useId()
</script>

<template>
  <fieldset>
    <legend class="mb-3 text-sm font-medium text-muted">
      {{ $t('settings.accent') }}
    </legend>
    <div class="flex flex-wrap gap-1">
      <label
        v-for="accent in accents"
        :key="accent"
        :title="$t(`accents.${accent}`)"
        class="grid size-11 cursor-pointer place-items-center rounded-full border-2 border-transparent outline-offset-2 outline-primary
          has-checked:border-primary has-focus-visible:outline-2"
      >
        <input
          v-model="model"
          type="radio"
          :name="name"
          :value="accent"
          :aria-label="$t(`accents.${accent}`)"
          class="peer sr-only"
        >
        <span
          class="size-8 rounded-full"
          :style="{ backgroundColor: `var(--color-${accent}-600)` }"
        />
      </label>
    </div>
  </fieldset>
</template>
