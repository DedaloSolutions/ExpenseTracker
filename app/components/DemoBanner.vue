<script setup lang="ts">
const { $database } = useNuxtApp()
const { t, locale } = useI18n()
const notify = useNotify()

async function reset() {
  try {
    const { resetDemo } = await import('~/demo/reset')
    await resetDemo($database, locale.value)
    await navigateTo('/')
    notify.success(t('demo.restored'))
  } catch {
    notify.error()
  }
}
</script>

<template>
  <aside
    :aria-label="$t('demo.title')"
    class="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-primary/10 px-4 py-2 text-sm"
  >
    <p class="grow basis-60">
      <strong class="font-semibold text-highlighted">{{ $t('demo.title') }}.</strong>
      {{ $t('demo.description') }}
    </p>
    <div class="-ml-2.5 flex gap-1">
      <UButton
        icon="i-lucide-rotate-ccw"
        variant="ghost"
        :label="$t('demo.restore')"
        loading-auto
        @click="reset"
      />
      <UButton
        icon="i-lucide-code-xml"
        variant="ghost"
        to="https://github.com/DedaloSolutions/ExpenseTracker"
        target="_blank"
        :label="$t('demo.source')"
      />
    </div>
  </aside>
</template>
