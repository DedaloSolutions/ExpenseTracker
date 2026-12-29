<script setup lang="ts">
import { Capacitor } from '@capacitor/core'

const { t, locale, locales } = useI18n()
const hasWidget = Capacitor.getPlatform() === 'android'
const colorMode = useColorMode()
const preferences = usePreferences()

const themes = computed(() => [
  { value: 'system', label: t('settings.themeSystem'), icon: 'i-lucide-monitor-smartphone' },
  { value: 'light', label: t('settings.themeLight'), icon: 'i-lucide-sun' },
  { value: 'dark', label: t('settings.themeDark'), icon: 'i-lucide-moon' }
])

const languages = computed(() => locales.value.map(({ code, name }) => ({ value: code, label: name ?? code })))

const accent = computed({
  get: () => preferences.accent.value,
  set: preferences.setAccent
})

const language = computed({
  get: () => locale.value,
  set: preferences.setLocale
})
</script>

<template>
  <div>
    <PageHeader :title="$t('nav.settings')" />

    <div class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6">
      <AppPanel :title="$t('settings.appearance')">
        <div class="space-y-6">
          <ChoiceGroup
            v-model="colorMode.preference"
            :legend="$t('settings.theme')"
            :options="themes"
          />
          <AccentPicker v-model="accent" />
        </div>
      </AppPanel>

      <!-- I dati inventati non devono finire su un server vero -->
      <ServerPanel v-if="!$config.public.isDemo" />
      <BackupPanel />
      <PlacesPanel />
      <WidgetPanel v-if="hasWidget" />

      <AppPanel :title="$t('settings.languageSection')">
        <ChoiceGroup
          v-model="language"
          :legend="$t('settings.language')"
          :options="languages"
        />
      </AppPanel>
    </div>
  </div>
</template>
