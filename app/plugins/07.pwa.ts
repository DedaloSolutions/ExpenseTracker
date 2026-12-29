import { useEventListener } from '@vueuse/core'

/** Copia offline dell'app web e avviso quando ne arriva una versione nuova. */
export default defineNuxtPlugin({
  name: 'pwa',
  setup(nuxtApp) {
    const isUpdateReady = ref(false)
    let registration: ServiceWorkerRegistration | undefined

    async function register() {
      const { baseURL } = nuxtApp.$config.app
      const current = await navigator.serviceWorker.register(`${baseURL}sw.js`, { scope: baseURL, updateViaCache: 'none' })
      registration = current

      // Alla prima visita la pagina non è ancora gestita da un service worker: non c'è nulla da sostituire
      const check = () => isUpdateReady.value = !!navigator.serviceWorker.controller && !!current.waiting
      check()

      useEventListener(current, 'updatefound', () => {
        const { installing } = current
        installing?.addEventListener('statechange', check)
      })
      // Un'app installata può restare aperta per giorni
      useEventListener(document, 'visibilitychange', () => {
        if (document.visibilityState === 'visible')
          current.update().catch(() => {})
      })
    }

    // Nelle pagine HTTP il service worker non esiste: l'app funziona, ma solo con il server raggiungibile
    if (nuxtApp.$config.public.isPwa && 'serviceWorker' in navigator)
      nuxtApp.hook('app:mounted', () => {
        register().catch(error => console.error('Service worker', error))
      })

    // Solo nell'app installata: in una scheda alcuni browser mostrerebbero una richiesta
    if (matchMedia('(display-mode: standalone)').matches)
      navigator.storage?.persist?.().catch(() => {})

    function update() {
      const waiting = registration?.waiting

      if (!waiting)
        return location.reload()

      waiting.addEventListener('statechange', () => {
        if (waiting.state === 'activated')
          location.reload()
      })
      waiting.postMessage('activate')
    }

    return { provide: { pwa: { isUpdateReady: readonly(isUpdateReady), update } } }
  }
})
