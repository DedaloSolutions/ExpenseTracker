/** Campi comuni a tutti i record. */
export interface SyncedEntity {
  id: string
  /** Millisecondi dall'epoch. */
  createdAt: number
  updatedAt: number
  /** Valorizzato quando il record è eliminato: non viene mai rimosso fisicamente. */
  deletedAt: number | null
}

/** Record che appartiene a uno spazio: non lo cambia mai, vedi `expenses.move`. */
export interface SpacedEntity extends SyncedEntity {
  spaceId: string
}

/** Archivio separato, con le proprie spese e categorie. */
export interface Space {
  id: string
  /** Vuoto per quello iniziale: il nome mostrato segue la lingua dell'app */
  name: string
  color: string
  icon: string
  /** Falso se esiste solo su questo dispositivo */
  isRemote: boolean
  /** Il server ha tolto l'accesso, ma qui ci sono modifiche mai inviate */
  isRevoked: boolean
}

export interface Category extends SpacedEntity {
  name: string
  color: string
  icon: string
  position: number
}

export interface Place extends SyncedEntity {
  name: string
  latitude: number
  longitude: number
  radiusMeters: number
  /** Luoghi come casa o lavoro, per cui non inviare promemoria. */
  ignored: boolean
}

export interface Expense extends SpacedEntity {
  /** Giorno locale in formato YYYY-MM-DD, senza fuso orario. */
  date: string
  amountCents: number
  note: string
  categoryId: string
  placeId: string | null
}

/** Spesa attesa, con un importo stimato. Non entra nei totali finché non viene pagata. */
export interface PlannedExpense extends SpacedEntity {
  name: string
  amountCents: number
  categoryId: string
  /** Prossima scadenza */
  dueDate: string
  /** Giorno del mese scelto, che nei mesi più corti non si può rispettare */
  dueDay: number
  /** Ogni quanti mesi si ripete, 0 se mai */
  repeatMonths: number
  /** Giorno da cui si mette da parte: quando è stata aggiunta, poi l'ultimo pagamento */
  savingFrom: string
}

export type EntityInput<T extends SyncedEntity> = Omit<T, keyof SpacedEntity>

export interface CategoryTotal {
  categoryId: string
  totalCents: number
}

export interface DailyTotal {
  date: string
  totalCents: number
  count: number
}
