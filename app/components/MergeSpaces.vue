<script setup lang="ts">
/** Spese rimaste solo su questo dispositivo: si uniscono a uno spazio del server soltanto se lo decide l'utente. */
const { t } = useI18n()
const { spaces } = useRepositories()
const notify = useNotify()
const { usable, nameOf } = useSpaces()

defineExpose({ propose })

const { data: local } = await useLiveData('spaces-mergeable', async () =>
  Promise.all((await spaces.listMergeable()).map(async space => ({ ...space, count: await spaces.countExpenses(space.id) }))))

const targets = computed(() => usable.value.filter(({ isRemote }) => isRemote))
const sourceId = ref<string | null>(null)
const targetId = ref<string>()
const working = ref(false)
const source = computed(() => local.value?.find(({ id }) => id === sourceId.value))
const isOpen = computed({
  get: () => source.value !== undefined && targets.value.length > 0,
  set: value => !value && (sourceId.value = null)
})

function choose(id: string | undefined) {
  sourceId.value = id ?? null
  targetId.value = targets.value[0]?.id
}

async function merge() {
  working.value = true

  try {
    await spaces.merge(sourceId.value!, targetId.value!)
    sourceId.value = null
    notify.success(t('spaces.merged'))
  } catch {
    notify.error()
  } finally {
    working.value = false
  }
}

/** Dopo un nuovo collegamento la scelta viene proposta subito. */
async function propose() {
  await refreshNuxtData('spaces-mergeable')
  choose(local.value?.[0]?.id)
}
</script>

<template>
  <div
    v-if="local?.length && targets.length > 0"
    class="space-y-3"
  >
    <div
      v-for="space in local"
      :key="space.id"
      class="rounded-xl bg-elevated/60 p-4 text-sm"
    >
      <p class="font-medium text-highlighted">
        {{ $t('spaces.localTitle') }}
      </p>
      <p class="mt-1 mb-3 text-muted">
        {{ $t('spaces.local', { name: nameOf(space), count: space.count }, space.count) }}
      </p>
      <UButton
        color="neutral"
        variant="outline"
        size="lg"
        icon="i-lucide-merge"
        :label="$t('spaces.merge')"
        @click="choose(space.id)"
      />
    </div>

    <AppDialog
      v-model:open="isOpen"
      :title="$t('spaces.mergeTitle')"
    >
      <div class="space-y-4">
        <UFormField :label="$t('spaces.mergeTarget')">
          <USelect
            v-model="targetId"
            :items="targets.map(space => ({ value: space.id, label: nameOf(space), icon: `i-lucide-${space.icon}` }))"
            size="xl"
            class="w-full"
          />
        </UFormField>
        <p>{{ $t('spaces.mergeText', source?.count ?? 0) }}</p>
        <p class="text-sm text-muted">
          {{ $t('spaces.mergeHint') }}
        </p>
      </div>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          size="lg"
          :label="$t('spaces.keepLocal')"
          @click="sourceId = null"
        />
        <UButton
          size="lg"
          :label="$t('spaces.merge')"
          :loading="working"
          :disabled="!targetId"
          @click="merge"
        />
      </template>
    </AppDialog>
  </div>
</template>
