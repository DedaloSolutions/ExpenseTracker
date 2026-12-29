import { registerPlugin } from '@capacitor/core'

export type AppPermission = 'location' | 'background' | 'notifications' | 'camera'
/** "blocked": il sistema non mostra più la richiesta, si può cambiare solo dalle impostazioni. */
export type AppPermissionState = 'granted' | 'prompt' | 'blocked'

interface PermissionsPlugin {
  check(options: { permission: AppPermission }): Promise<{ state: AppPermissionState }>
  request(options: { permission: AppPermission }): Promise<{ state: AppPermissionState }>
  openSettings(options: { permission: AppPermission }): Promise<void>
}

/** Disponibile solo su Android, vedi PermissionsPlugin.kt. */
export const AppPermissions = registerPlugin<PermissionsPlugin>('AppPermissions')
