<script setup lang="ts">
/** Impostazioni del widget di Android. */
const { settings } = useRepositories()
const notify = useNotify()

const { hasMany, options, list } = useSpaces()

const [{ data: hidden }, { data: space }, { data: canPin }] = await Promise.all([
  useLiveData('widget-hidden', async () => await settings.get(HIDE_AMOUNTS_KEY) === true),
  useLiveData('widget-space', async () => await settings.get(WIDGET_SPACE_KEY) as string | undefined ?? null),
  useAsyncData('widget-can-pin', () => Widget.canPin().then(({ value }) => value, () => false))
])

const setHidden = (value: boolean) => settings.set(HIDE_AMOUNTS_KEY, value).catch(() => notify.error())
// Se lo spazio scelto non c'è più il widget mostra il primo
const shown = computed(() => list.value.find(({ id }) => id === space.value)?.id ?? list.value[0]!.id)
const setSpace = (id: string) => settings.set(WIDGET_SPACE_KEY, id).catch(() => notify.error())
const pin = () => Widget.pin().catch(() => notify.error())
</script>

<template>
  <AppPanel :title="$t('widget.title')">
    <div class="space-y-4">
      <p class="text-sm text-muted">
        {{ $t('widget.intro') }}
      </p>
      <UFormField
        v-if="hasMany"
        :label="$t('widget.space')"
      >
        <USelect
          :model-value="shown"
          :items="options"
          size="xl"
          class="w-full"
          @update:model-value="setSpace"
        />
      </UFormField>
      <USwitch
        :model-value="hidden ?? false"
        size="xl"
        :label="$t('widget.hide')"
        :description="$t('widget.hideHint')"
        @update:model-value="setHidden"
      />
      <UButton
        v-if="canPin"
        icon="i-lucide-plus"
        size="xl"
        :label="$t('widget.pin')"
        @click="pin"
      />
    </div>
  </AppPanel>
</template>
