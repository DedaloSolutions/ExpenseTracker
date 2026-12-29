<script setup lang="ts">
const { color = 'slate', icon = 'tag' } = defineProps<{ color?: string, icon?: string }>()

// Una categoria sincronizzata da una versione più nuova può avere un'icona che qui non c'è
const name = computed(() => `i-lucide-${recordIcons.includes(icon) ? icon : 'tag'}`)
</script>

<template>
  <span
    class="category-tint grid size-10 shrink-0 place-items-center rounded-xl"
    :style="{ '--category': `var(--color-${color}-500)`, '--category-ink': `var(--color-${color}-700)`, '--category-ink-dark': `var(--color-${color}-300)` }"
    aria-hidden="true"
  >
    <UIcon
      :name="name"
      class="size-5"
    />
  </span>
</template>
