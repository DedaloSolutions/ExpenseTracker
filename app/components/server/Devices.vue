<script setup lang="ts">
const format = useFormat()
const { devices, spaces, send, attempt, refresh } = useAdmin()
const working = ref(false)

async function run(action: () => Promise<unknown>) {
  working.value = true
  await attempt(async () => {
    await action()
    await refresh()
  })
  working.value = false
}

const revoke = (id: string) => run(() => send(`devices/${id}`, { method: 'DELETE' }))
const setAccess = (id: string, ids: string[]) => run(() => send(`devices/${id}`, { method: 'PUT', body: { spaces: ids } }))
</script>

<template>
  <AppPanel :title="$t('server.devices')">
    <template v-if="devices.length > 0">
      <p class="text-sm text-muted">
        {{ $t('server.accessHint') }}
      </p>
      <ul class="divide-y divide-default">
        <li
          v-for="device in devices"
          :key="device.id"
          class="py-4"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate font-medium text-highlighted">
                {{ device.name }}
              </p>
              <p class="text-sm text-muted">
                {{ device.lastSeenAt ? $t('server.lastSeen', { time: format.dateTime(device.lastSeenAt) }) : $t('server.neverSeen') }}
              </p>
            </div>
            <UButton
              color="error"
              variant="ghost"
              size="lg"
              :label="$t('server.revoke')"
              :aria-label="$t('server.revokeDevice', { name: device.name })"
              :disabled="working"
              @click="revoke(device.id)"
            />
          </div>
          <ServerSpaceChecks
            v-if="spaces.length > 0"
            class="mt-1"
            :model-value="device.spaces"
            :legend="$t('server.access', { name: device.name })"
            hide-legend
            :disabled="working"
            @update:model-value="setAccess(device.id, $event)"
          />
        </li>
      </ul>
    </template>
    <UEmpty
      v-else
      variant="naked"
      icon="i-lucide-monitor-smartphone"
      :title="$t('server.noDevices')"
    />
  </AppPanel>
</template>
