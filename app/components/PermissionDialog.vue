<script setup lang="ts">
/** Spiega un permesso prima che compaia la richiesta del sistema, vedi usePermissions. */
const { prompt, reply, isNative } = usePermissions()

// Il testo resta visibile durante l'animazione di chiusura
const current = shallowRef(prompt.value)
watch(prompt, value => current.value = value ?? current.value)

const isOpen = computed({
  get: () => prompt.value !== null,
  set: open => !open && reply(false)
})

const icons = {
  location: 'i-lucide-map-pin',
  background: 'i-lucide-map-pinned',
  notifications: 'i-lucide-bell',
  camera: 'i-lucide-camera'
}
</script>

<template>
  <AppDialog
    v-model:open="isOpen"
    :title="current ? $t(`permissions.${current.permission}.title`) : ''"
    :expandable="false"
  >
    <div
      v-if="current"
      class="flex gap-4"
    >
      <span class="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        <UIcon
          :name="icons[current.permission]"
          class="size-6"
        />
      </span>
      <div class="space-y-3">
        <p>{{ $t(`permissions.${current.permission}.text`) }}</p>
        <p
          v-if="current.isBlocked"
          class="text-sm font-medium"
        >
          {{ $t(isNative ? 'permissions.blocked' : 'permissions.blockedBrowser') }}
        </p>
        <p
          v-else-if="current.permission === 'background'"
          class="text-sm font-medium"
        >
          {{ $t('permissions.background.how') }}
        </p>
      </div>
    </div>
    <template #footer>
      <UButton
        color="neutral"
        variant="ghost"
        size="lg"
        :label="$t('permissions.later')"
        @click="reply(false)"
      />
      <UButton
        v-if="isNative || !current?.isBlocked"
        size="lg"
        :label="$t(current?.isBlocked ? 'permissions.openSettings' : 'permissions.continue')"
        @click="reply(true)"
      />
    </template>
  </AppDialog>
</template>
