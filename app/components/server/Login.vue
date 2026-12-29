<script setup lang="ts">
const { login } = useAdmin()
const form = reactive({ username: '', password: '' })

async function submit() {
  await login(form.username.trim(), form.password)
  form.password = ''
}
</script>

<template>
  <AppPanel :title="$t('server.login')">
    <form
      class="space-y-4"
      @submit.prevent="submit"
    >
      <UFormField :label="$t('server.username')">
        <UInput
          v-model="form.username"
          autocomplete="username"
          autocapitalize="none"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UFormField
        :label="$t('server.password')"
        :help="$t('server.initial')"
      >
        <UInput
          v-model="form.password"
          type="password"
          autocomplete="current-password"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UButton
        type="submit"
        size="xl"
        :label="$t('server.enter')"
        loading-auto
      />
    </form>
  </AppPanel>
</template>
