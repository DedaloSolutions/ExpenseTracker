/** Applica le preferenze salvate prima di mostrare l'app. */
export default defineNuxtPlugin({
  name: 'preferences',
  dependsOn: ['database', 'i18n:plugin'],
  async setup({ $i18n, $repositories }) {
    const [accent, savedLocale] = await Promise.all([
      $repositories.settings.get('accent'),
      $repositories.settings.get('locale')
    ])

    if (isAccent(accent))
      useAppConfig().ui.colors.primary = accent

    const languages = typeof savedLocale === 'string' ? [savedLocale] : navigator.languages
    await $i18n.setLocale(matchLocale(languages, $i18n.localeCodes.value, $i18n.defaultLocale))
  }
})
