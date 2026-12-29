<script setup lang="ts">
/** Visibile solo se è collegato un server. */
const { state, status } = useSync()
</script>

<template>
  <NuxtLink
    v-if="state.url"
    to="/settings"
    :title="status.text"
    class="flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-medium outline-primary hover:bg-elevated focus-visible:outline-2 xl:justify-start"
    :class="status.isError ? 'text-error' : 'text-muted'"
  >
    <UIcon
      :name="status.icon"
      class="size-5 shrink-0"
      :class="{ 'animate-spin': state.syncing }"
    />
    <span
      role="status"
      class="max-xl:sr-only"
    >{{ status.text }}</span>
  </NuxtLink>
</template>
