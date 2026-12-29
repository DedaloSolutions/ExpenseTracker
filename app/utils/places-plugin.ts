import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { ReminderPlace } from '~/database/repositories/places'

interface PlacesPlugin {
  /** Senza coordinate se il telefono non trova la posizione in tempo. */
  position(): Promise<Partial<Position>>
  /** Sostituisce i luoghi sorvegliati: un elenco vuoto disattiva i promemoria. */
  setReminders(options: { places: ReminderPlace[], language: string }): Promise<void>
  /** Una spesa appena inserita rende inutile il promemoria della visita in corso. */
  expenseAdded(): Promise<void>
  /** Luoghi ignorati dalla notifica ad app chiusa: ogni elenco è restituito una volta sola. */
  takeIgnored(): Promise<{ ids: string[] }>
  addListener(event: 'openReminder', listener: (data: { placeId: string }) => void): Promise<PluginListenerHandle>
}

/** Disponibile solo su Android, vedi PlacesPlugin.kt. */
export const PlacesNative = registerPlugin<PlacesPlugin>('Places')
