<script setup lang="ts">
import { BackupError } from '#shared/utils/backup-error'

/** Amministrazione del server. Presente solo quando l'app è servita da lui, vedi nuxt.config.ts. */
const { session, error, send, refresh, close } = useAdmin()

async function importFile(content: string, dryRun: boolean, targets?: string[]): Promise<ImportSummary> {
  try {
    const summary = await send<ImportSummary>('import', { method: 'POST', body: { content, dryRun, targets } })

    if (!dryRun)
      await refresh()

    return summary
  } catch (reason) {
    const { data } = reason as { data?: { data?: Pick<BackupError, 'kind' | 'table' | 'position'> } }
    throw data?.data?.kind ? new BackupError(data.data.kind, data.data.table, data.data.position) : reason
  }
}

// Tornando sulla pagina si deve accedere di nuovo
onUnmounted(() => close())
</script>

<template>
  <div>
    <PageHeader :title="$t('server.title')" />

    <p
      v-if="error"
      role="alert"
      class="mb-4 font-medium text-error"
    >
      {{ error }}
    </p>

    <ServerLogin
      v-if="!session"
      class="max-w-md"
    />
    <ServerCredentials
      v-else-if="session.mustChange"
      class="max-w-md"
    />
    <div
      v-else
      class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6"
    >
      <div class="grid gap-4 md:gap-6">
        <ServerSpaces />
        <ServerDevices />
      </div>

      <div class="grid gap-4 md:gap-6">
        <ServerPairing />

        <AppPanel :title="$t('server.import')">
          <p class="mb-4 text-sm text-muted">
            {{ $t('server.importHint') }}
          </p>
          <ImportButton
            :preview="(content, targets) => importFile(content, true, targets)"
            :run="(content, targets) => importFile(content, false, targets)"
          />
        </AppPanel>

        <ServerCredentials />
      </div>
    </div>
  </div>
</template>
