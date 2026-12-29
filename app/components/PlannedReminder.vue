<script setup lang="ts">
/** Nella pagina delle spese ricorda le scadenze arrivate: l'app non le registra mai da sola. */
const { planned } = useRepositories()
const { current } = useSpaces()
const today = useToday()

const spaceId = computed(() => current.value.id)
const { data } = await useLiveData('planned', () => planned.list(spaceId.value), [spaceId])
const due = computed(() => (data.value ?? []).filter(({ dueDate }) => dueDate <= today.value))
</script>

<template>
  <NuxtLink
    v-if="due.length > 0"
    to="/overview#planned"
    class="mb-4 flex animate-[rise_200ms_ease-out] items-center gap-3 rounded-2xl border border-default bg-default p-3 text-sm font-medium text-highlighted outline-primary transition-colors hover:border-accented focus-visible:outline-2 md:mb-6 md:px-6"
  >
    <UIcon
      name="i-lucide-calendar-clock"
      class="size-5 shrink-0 text-primary"
    />
    <span class="min-w-0 flex-1">{{ $t('planned.due', { count: due.length, name: due[0]!.name }, due.length) }}</span>
    <UIcon
      name="i-lucide-chevron-right"
      class="size-4 shrink-0 text-dimmed"
    />
  </NuxtLink>
</template>
