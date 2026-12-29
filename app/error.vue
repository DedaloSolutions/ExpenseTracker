<script setup lang="ts">
import type { NuxtError } from '#app'

const { error } = defineProps<{ error: NuxtError }>()
const { $i18n } = useNuxtApp()

const isNotFound = computed(() => error.status === 404)

function recover() {
  // Per gli altri errori serve ripartire da zero, database compreso
  if (isNotFound.value)
    clearError({ redirect: '/' })
  else
    location.reload()
}
</script>

<template>
  <main class="grid min-h-dvh place-items-center p-6">
    <UEmpty
      variant="naked"
      :icon="isNotFound ? 'i-lucide-map-pin-off' : 'i-lucide-triangle-alert'"
      :title="$i18n.t(isNotFound ? 'error.notFoundTitle' : 'error.title')"
      :description="$i18n.t(isNotFound ? 'error.notFoundDescription' : 'error.description')"
      :actions="[{ label: $i18n.t(isNotFound ? 'error.home' : 'error.retry'), onClick: recover }]"
    />
  </main>
</template>
