<script setup lang="ts">
const LAST_EXPORT_KEY = 'backup.lastExportAt'

const { backup, settings } = useRepositories()
const format = useFormat()
const notify = useNotify()
const today = useToday()
const { current } = useSpaces()

const { data: lastExport } = await useLiveData('backup-last', async () => await settings.get(LAST_EXPORT_KEY) as number | undefined ?? null)

async function download() {
  let content: string

  try {
    content = await backup.export()
  } catch {
    notify.error()
    return
  }

  try {
    await saveFile(`expensetracker-${today.value}.json`, content)
    await settings.set(LAST_EXPORT_KEY, Date.now())
  } catch (error) {
    // Chiudere la finestra di condivisione senza scegliere non è un errore
    if (!/cancel/i.test(String(error)))
      notify.error()
  }
}
</script>

<template>
  <AppPanel :title="$t('backup.title')">
    <p class="text-sm text-muted">
      {{ $t('backup.intro') }}
    </p>
    <p class="mt-2 mb-4 text-sm text-muted">
      {{ lastExport ? $t('backup.last', { time: format.dateTime(lastExport) }) : $t('backup.never') }}
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton
        icon="i-lucide-download"
        size="xl"
        :label="$t('backup.export')"
        loading-auto
        @click="download"
      />
      <ImportButton
        :preview="(content, targets) => backup.preview(content, { spaceId: current.id, targets })"
        :run="(content, targets) => backup.import(content, { spaceId: current.id, targets })"
      />
    </div>
  </AppPanel>
</template>
