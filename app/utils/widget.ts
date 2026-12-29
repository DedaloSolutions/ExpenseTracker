import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

interface WidgetPlugin {
  /** Totali in centesimi per giorno: il widget ne ricava oggi e il mese, anche ad app chiusa. */
  update(options: { days: Record<string, number>, language: string, hideAmounts: boolean, space: string }): Promise<void>
  canPin(): Promise<{ value: boolean }>
  pin(): Promise<void>
  addListener(event: 'addExpense', listener: () => void): Promise<PluginListenerHandle>
}

/** Disponibile solo su Android, vedi WidgetPlugin.kt. */
export const Widget = registerPlugin<WidgetPlugin>('Widget')

export const HIDE_AMOUNTS_KEY = 'widget.hideAmounts'
export const WIDGET_SPACE_KEY = 'widget.space'
