<script setup lang="ts">
/** Riga di un elenco modificabile: categorie e spazi. */
defineProps<{ name: string, color: string, icon: string, detail?: string }>()
defineEmits<{ edit: [] }>()
</script>

<template>
  <button
    type="button"
    class="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-default bg-default p-3 text-left outline-primary transition-colors hover:border-accented focus-visible:outline-2"
    @click="$emit('edit')"
  >
    <CategoryIcon
      :color="color"
      :icon="icon"
    />
    <span class="min-w-0 flex-1">
      <span class="block truncate font-medium text-highlighted">{{ name }}</span>
      <span
        v-if="detail"
        class="block truncate text-sm text-muted"
      >{{ detail }}</span>
    </span>
    <UIcon
      name="i-lucide-pencil"
      class="size-4 shrink-0 text-dimmed"
    />
  </button>
</template>
