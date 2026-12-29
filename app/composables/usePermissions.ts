import { Capacitor } from '@capacitor/core'

/** "dismissed": l'utente ha detto di no nell'app, quindi la richiesta del sistema non è stata consumata. */
export type PermissionOutcome = 'granted' | 'dismissed' | 'denied'

let answer: ((accepted: boolean) => void) | undefined

async function browserState(permission: AppPermission): Promise<AppPermissionState> {
  if (permission !== 'location')
    return 'blocked'

  const { state } = await navigator.permissions.query({ name: 'geolocation' })
  return state === 'denied' ? 'blocked' : state
}

/** Torna quando l'utente rientra dalle impostazioni di Android. */
const returnToApp = () => new Promise<void>((resolve) => {
  const listener = () => {
    if (document.visibilityState === 'visible') {
      document.removeEventListener('visibilitychange', listener)
      resolve()
    }
  }
  document.addEventListener('visibilitychange', listener)
})

/**
 * Prima di ogni richiesta del sistema l'app spiega a che cosa serve: Android ne concede solo un paio,
 * poi le blocca. La finestra è PermissionDialog, presente nel layout.
 */
export function usePermissions() {
  const isNative = Capacitor.getPlatform() === 'android'
  const prompt = useState<{ permission: AppPermission, isBlocked: boolean } | null>('permission-prompt', () => null)

  const check = async (permission: AppPermission) =>
    isNative ? (await AppPermissions.check({ permission })).state : browserState(permission)

  function ask(permission: AppPermission, isBlocked: boolean): Promise<boolean> {
    answer?.(false)
    prompt.value = { permission, isBlocked }
    return new Promise(resolve => answer = resolve)
  }

  return {
    isNative,
    prompt: readonly(prompt),
    check,

    reply(accepted: boolean) {
      prompt.value = null
      answer?.(accepted)
      answer = undefined
    },

    async ensure(permission: AppPermission): Promise<PermissionOutcome> {
      const state = await check(permission)

      if (state === 'granted')
        return 'granted'

      if (!await ask(permission, state === 'blocked'))
        return 'dismissed'

      if (state === 'blocked') {
        // Un browser non permette di aprire le sue impostazioni
        if (isNative) {
          const returned = returnToApp()
          await AppPermissions.openSettings({ permission })
          await returned
        }
      } else if (isNative) {
        await AppPermissions.request({ permission })
      } else {
        await new Promise<void>(resolve => navigator.geolocation.getCurrentPosition(() => resolve(), () => resolve()))
      }

      return await check(permission) === 'granted' ? 'granted' : 'denied'
    }
  }
}
