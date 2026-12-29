import { App } from '@capacitor/app'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

export default defineNuxtPlugin(async () => {
  if (!Capacitor.isNativePlatform())
    return

  const router = useRouter()
  const colorMode = useColorMode()

  // Prima chiude ciò che è aperto, poi torna alla pagina principale, infine esce
  await App.addListener('backButton', async () => {
    if (backStack.handle())
      return

    if (router.currentRoute.value.path !== '/')
      await router.replace('/')
    else
      await App.minimizeApp()
  })

  // "Dark" indica icone chiare su sfondo scuro
  watch(() => colorMode.value, (value) => {
    SystemBars.setStyle({ style: value === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
  }, { immediate: true })
})
