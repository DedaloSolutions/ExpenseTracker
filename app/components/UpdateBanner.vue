<script setup lang="ts">
/** L'aggiornamento ricarica l'app: decide l'utente quando, così non perde ciò che sta scrivendo. */
const { isUpdateReady, update } = useNuxtApp().$pwa
</script>

<template>
  <div role="status">
    <div
      v-if="isUpdateReady"
      class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-primary/10 px-4 py-2 text-sm"
    >
      <p class="grow font-medium text-highlighted">
        {{ $t('pwa.updateReady') }}
      </p>
      <UButton
        icon="i-lucide-refresh-cw"
        variant="ghost"
        class="-ml-2.5"
        :label="$t('pwa.update')"
        @click="update"
      />
    </div>
  </div>
</template>
