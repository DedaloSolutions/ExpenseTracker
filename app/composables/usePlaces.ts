import { Capacitor } from '@capacitor/core'

const ENABLED_KEY = 'places.enabled'
const REMINDERS_KEY = 'places.reminders'

function browserPosition(): Promise<Position | null> {
  return new Promise(resolve => navigator.geolocation.getCurrentPosition(
    ({ coords: { latitude, longitude, accuracy } }) => resolve({ latitude, longitude, accuracy }),
    () => resolve(null),
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
  ))
}

async function devicePosition(): Promise<Position | null> {
  const position = await PlacesNative.position()
  return position.latitude === undefined ? null : position as Position
}

/** Riconoscimento dei luoghi e promemoria: tutto facoltativo e disattivato all'inizio. */
export function usePlaces() {
  const { places, settings } = useRepositories()
  const { ensure } = usePermissions()
  const canRemind = Capacitor.getPlatform() === 'android'

  const isEnabled = async () => await settings.get(ENABLED_KEY) === true
  const hasReminders = async () => canRemind && await isEnabled() && await settings.get(REMINDERS_KEY) === true

  /** Null se la funzione è spenta, il permesso manca o la posizione non si trova: non è mai un errore. */
  async function locate(): Promise<Position | null> {
    try {
      return await isEnabled() ? await (canRemind ? devicePosition() : browserPosition()) : null
    } catch {
      return null
    }
  }

  return {
    /** I promemoria esistono solo nell'app Android: un browser non può sorvegliare i luoghi da chiuso */
    canRemind,
    isEnabled,
    hasReminders,
    locate,

    async enable(): Promise<PermissionOutcome> {
      const outcome = await ensure('location')

      if (outcome === 'granted')
        await settings.set(ENABLED_KEY, true)

      return outcome
    },

    async disable() {
      await settings.set(REMINDERS_KEY, false)
      await settings.set(ENABLED_KEY, false)
    },

    async enableReminders(): Promise<PermissionOutcome> {
      // Android vuole una richiesta alla volta, e la posizione ad app chiusa per ultima
      for (const permission of ['location', 'notifications', 'background'] as const) {
        const outcome = await ensure(permission)

        if (outcome !== 'granted')
          return outcome
      }

      await settings.set(REMINDERS_KEY, true)
      return 'granted'
    },

    disableReminders: () => settings.set(REMINDERS_KEY, false),

    /** Eseguito dopo il salvataggio, che quindi non aspetta mai la posizione. */
    async afterSave(expense: Expense, { position, placeId }: { position: Promise<Position | null>, placeId: string | null }) {
      try {
        if (canRemind)
          await PlacesNative.expenseAdded()

        if (placeId) {
          await places.attachPlace(expense.id, placeId)
          return
        }

        const found = await position

        // Una spesa di un altro giorno non è stata fatta qui
        if (found && expense.date === toIsoDate(new Date()))
          await places.attachPosition(expense.id, found)
      } catch (error) {
        console.error('Places', error)
      }
    }
  }
}
