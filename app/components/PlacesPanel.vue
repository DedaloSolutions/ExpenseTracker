<script setup lang="ts">
const notify = useNotify()
const { check } = usePermissions()
const { canRemind, isEnabled, hasReminders, enable, disable, enableReminders, disableReminders } = usePlaces()

const [{ data: enabled }, { data: reminders }, { data: isMissing, refresh: checkPermissions }] = await Promise.all([
  useLiveData('places-enabled', isEnabled),
  useLiveData('places-reminders', hasReminders),
  // I permessi si possono togliere dalle impostazioni di Android in qualsiasi momento
  useLiveData('places-missing', async () => {
    if (!await hasReminders())
      return false

    const states = await Promise.all([check('location'), check('background'), check('notifications')])
    return states.some(state => state !== 'granted')
  })
])

const working = ref(false)
const isDenied = ref(false)

async function run(action: () => Promise<unknown>) {
  working.value = true
  isDenied.value = false

  try {
    isDenied.value = await action() === 'denied'
    await checkPermissions()
  } catch {
    notify.error()
  } finally {
    working.value = false
  }
}

const toggle = (value: boolean) => run(value ? enable : disable)

const toggleReminders = (value: boolean) => run(value ? enableReminders : disableReminders)
</script>

<template>
  <AppPanel :title="$t('places.title')">
    <div class="space-y-4">
      <p class="text-sm text-muted">
        {{ $t('places.intro') }}
      </p>
      <USwitch
        :model-value="enabled ?? false"
        size="xl"
        :loading="working"
        :label="$t('places.enable')"
        :description="$t('places.enableHint')"
        @update:model-value="toggle"
      />
      <USwitch
        v-if="canRemind && enabled"
        :model-value="reminders ?? false"
        size="xl"
        :loading="working"
        :label="$t('places.reminders')"
        :description="$t('places.remindersHint')"
        @update:model-value="toggleReminders"
      />
      <div
        v-if="isDenied || isMissing"
        role="alert"
        class="space-y-2 text-sm"
      >
        <p class="font-medium text-error">
          {{ $t(isDenied ? 'places.denied' : 'places.missing') }}
        </p>
        <UButton
          v-if="isMissing"
          color="neutral"
          variant="soft"
          size="lg"
          :label="$t('places.restore')"
          @click="run(enableReminders)"
        />
      </div>
      <UButton
        to="/places"
        icon="i-lucide-map-pin"
        color="neutral"
        variant="soft"
        size="xl"
        :label="$t('places.manage')"
      />
    </div>
  </AppPanel>
</template>
