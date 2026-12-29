<script setup lang="ts">
const { title } = defineProps<{
  title: string
  /** La pagina mostra i dati di uno spazio: se ce n'è più di uno si può cambiare */
  spaced?: boolean
}>()

useHead({ title: () => `${title} · ExpenseTracker` })
</script>

<template>
  <header class="mb-6">
    <SpaceSwitcher
      v-if="spaced"
      class="mb-1 -ml-2.5"
    />
    <div class="flex min-h-10 items-center justify-between gap-4">
      <h1 class="text-2xl font-bold tracking-tight text-highlighted md:text-3xl">
        {{ title }}
      </h1>
      <div class="flex items-center gap-2">
        <SyncStatus class="md:hidden" />
        <slot />
      </div>
    </div>
  </header>
</template>
