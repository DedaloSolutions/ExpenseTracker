<script setup lang="ts">
/** Spazi che il server non concede più, ma con dati che forse esistono solo qui. */
const { spaces, backup } = useRepositories()
const { list, nameOf } = useSpaces()
const notify = useNotify()
const today = useToday()

const revoked = computed(() => list.value.filter(({ isRevoked }) => isRevoked))
const discarding = ref<Space | null>(null)
const isConfirming = computed({ get: () => discarding.value !== null, set: value => !value && (discarding.value = null) })

async function download(id: string) {
  try {
    await saveFile(`expensetracker-${today.value}.json`, await backup.export(id))
  } catch (error) {
    // Chiudere la finestra di condivisione senza scegliere non è un errore
    if (!/cancel/i.test(String(error)))
      notify.error()
  }
}

async function discard() {
  try {
    await spaces.discard(discarding.value!.id)
    discarding.value = null
  } catch {
    notify.error()
  }
}
</script>

<template>
  <div
    v-if="revoked.length > 0"
    class="mb-4 space-y-3"
  >
    <UAlert
      v-for="space in revoked"
      :key="space.id"
      role="alert"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="$t('spaces.revokedTitle', { name: nameOf(space) })"
      :description="$t('spaces.revoked')"
    >
      <template #actions>
        <UButton
          color="neutral"
          variant="outline"
          :label="$t('backup.export')"
          loading-auto
          @click="download(space.id)"
        />
        <UButton
          color="error"
          variant="ghost"
          :label="$t('spaces.discard')"
          @click="discarding = space"
        />
      </template>
    </UAlert>

    <AppDialog
      v-model:open="isConfirming"
      :title="$t('spaces.discardTitle', { name: discarding ? nameOf(discarding) : '' })"
      :expandable="false"
    >
      <p>{{ $t('spaces.discardText') }}</p>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          size="lg"
          :label="$t('backup.cancel')"
          @click="discarding = null"
        />
        <UButton
          color="error"
          size="lg"
          :label="$t('actions.delete')"
          @click="discard"
        />
      </template>
    </AppDialog>
  </div>
</template>
