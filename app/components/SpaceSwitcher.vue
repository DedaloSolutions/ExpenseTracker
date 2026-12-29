<script setup lang="ts">
/** Visibile solo se c'è più di uno spazio. */
const { current, select, hasMany, options } = useSpaces()
const notify = useNotify()

const change = (id: string) => select(id).catch(() => notify.error())
</script>

<template>
  <USelect
    v-if="hasMany"
    :model-value="current.id"
    :items="options"
    :icon="`i-lucide-${current.icon}`"
    variant="ghost"
    size="lg"
    class="max-w-full font-semibold text-primary"
    :aria-label="$t('spaces.current')"
    @update:model-value="change"
  />
</template>
