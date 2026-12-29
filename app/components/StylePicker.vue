<script setup lang="ts" generic="T extends string">
/** Scelta di colore e, se previste, icona. */
defineProps<{ icons?: readonly T[] }>()

const color = defineModel<string>('color', { required: true })
const icon = defineModel<string>('icon')
const id = useId()
</script>

<template>
  <div class="space-y-6">
    <fieldset>
      <legend class="mb-2 text-sm font-medium">
        {{ $t('categories.color') }}
      </legend>
      <div class="grid grid-cols-6 gap-1 sm:grid-cols-12">
        <label
          v-for="option in categoryColors"
          :key="option"
          class="grid aspect-square cursor-pointer place-items-center rounded-full border-2 border-transparent outline-primary has-checked:border-inverted has-focus-visible:outline-2"
        >
          <input
            v-model="color"
            type="radio"
            :name="`${id}-color`"
            :value="option"
            :aria-label="$t(`colors.${option}`)"
            class="sr-only"
          >
          <span
            class="size-7 rounded-full"
            :style="{ backgroundColor: `var(--color-${option}-500)` }"
          />
        </label>
      </div>
    </fieldset>

    <fieldset v-if="icons">
      <legend class="mb-2 text-sm font-medium">
        {{ $t('categories.icon') }}
      </legend>
      <div class="grid grid-cols-6 gap-1 sm:grid-cols-8">
        <label
          v-for="option in icons"
          :key="option"
          class="grid h-11 cursor-pointer place-items-center rounded-lg text-muted outline-primary hover:bg-elevated has-checked:bg-primary has-checked:text-inverted has-focus-visible:outline-2"
        >
          <input
            v-model="icon"
            type="radio"
            :name="`${id}-icon`"
            :value="option"
            :aria-label="$t(`icons.${option}`)"
            class="sr-only"
          >
          <UIcon
            :name="`i-lucide-${option}`"
            class="size-5"
          />
        </label>
      </div>
    </fieldset>
  </div>
</template>
