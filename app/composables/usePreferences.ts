/** Preferenze di questo dispositivo. Il tema chiaro/scuro è gestito da useColorMode. */
export function usePreferences() {
  const appConfig = useAppConfig()
  const { $i18n } = useNuxtApp()
  const { settings } = useRepositories()

  return {
    accent: computed(() => appConfig.ui.colors.primary as Accent),

    async setAccent(value: Accent) {
      appConfig.ui.colors.primary = value
      await settings.set('accent', value)
    },

    async setLocale(value: typeof $i18n.locale.value) {
      await $i18n.setLocale(value)
      await settings.set('locale', value)
    }
  }
}
