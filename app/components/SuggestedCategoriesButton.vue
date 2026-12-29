<script setup lang="ts">
/** Senza indicazioni le aggiunge allo spazio aperto. */
const { spaceId } = defineProps<{ spaceId?: string }>()

const { t } = useI18n()
const { current } = useSpaces()
const { categories } = useRepositories()
const notify = useNotify()

const add = () => categories
  .addSuggested(spaceId ?? current.value.id, suggestedCategories.map(({ key, ...category }) => ({ ...category, name: t(`suggested.${key}`) })))
  .catch(() => notify.error())
</script>

<template>
  <UButton
    icon="i-lucide-sparkles"
    size="xl"
    :label="$t('categories.addSuggested')"
    loading-auto
    @click="add"
  />
</template>
