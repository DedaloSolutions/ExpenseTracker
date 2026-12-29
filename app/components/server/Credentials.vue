<script setup lang="ts">
/** Cambio di username e password, obbligatorio finché la password è quella iniziale. */
const MINIMUM_LENGTH = 10

const { t } = useI18n()
const notify = useNotify()
const { session, changeCredentials } = useAdmin()

const isFirst = computed(() => session.value?.mustChange ?? false)
const form = reactive({ currentPassword: '', username: session.value?.username ?? '', password: '', repeated: '' })
const submitted = ref(false)
const working = ref(false)

const errors = computed(() => ({
  username: form.username.trim() ? undefined : t('server.usernameRequired'),
  password: (form.password || isFirst.value) && form.password.length < MINIMUM_LENGTH ? t('server.shortPassword') : undefined,
  repeated: form.password === form.repeated ? undefined : t('server.differentPasswords')
}))

async function submit() {
  submitted.value = true

  if (Object.values(errors.value).some(Boolean))
    return

  working.value = true
  const isSaved = await changeCredentials({ currentPassword: form.currentPassword, username: form.username.trim(), password: form.password || null })
  working.value = false

  if (isSaved) {
    Object.assign(form, { currentPassword: '', password: '', repeated: '' })
    submitted.value = false
    notify.success(t('server.credentialsSaved'))
  }
}
</script>

<template>
  <AppPanel :title="$t(isFirst ? 'server.firstTitle' : 'server.credentials')">
    <form
      class="space-y-4"
      novalidate
      @submit.prevent="submit"
    >
      <p class="text-sm text-muted">
        {{ $t(isFirst ? 'server.firstText' : 'server.credentialsHint') }}
      </p>
      <UFormField
        :label="$t('server.username')"
        :error="submitted && errors.username"
      >
        <UInput
          v-model="form.username"
          autocomplete="username"
          autocapitalize="none"
          maxlength="60"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UFormField :label="$t('server.currentPassword')">
        <UInput
          v-model="form.currentPassword"
          type="password"
          autocomplete="current-password"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UFormField
        :label="$t('server.newPassword')"
        :help="$t(isFirst ? 'server.newPasswordHint' : 'server.newPasswordOptional')"
        :error="submitted && errors.password"
      >
        <UInput
          v-model="form.password"
          type="password"
          autocomplete="new-password"
          maxlength="200"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UFormField
        :label="$t('server.repeatPassword')"
        :error="submitted && errors.repeated"
      >
        <UInput
          v-model="form.repeated"
          type="password"
          autocomplete="new-password"
          maxlength="200"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UButton
        type="submit"
        size="xl"
        :label="$t('actions.save')"
        :loading="working"
      />
    </form>
  </AppPanel>
</template>
