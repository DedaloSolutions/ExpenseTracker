const SEEDED_KEY = 'demo.seeded'

/** Nella demo pubblica l'app parte già piena di dati inventati. */
export default defineNuxtPlugin({
  name: 'seed-demo',
  dependsOn: ['database', 'preferences'],
  async setup({ $config, $database, $i18n, $repositories: { settings } }) {
    if (!$config.public.isDemo || await settings.get(SEEDED_KEY))
      return

    const { resetDemo } = await import('~/demo/reset')
    await resetDemo($database, $i18n.locale.value)
    await settings.set(SEEDED_KEY, true)
  }
})
