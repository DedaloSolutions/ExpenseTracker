import { daysInMonth, monthRange } from './date'
import { scopedId } from './scoped-id'

/** Ogni quanti mesi si può ripetere una spesa prevista; 0 = mai. */
export const repeatChoices = [0, 1, 2, 3, 6, 12, 24] as const
export const MAX_REPEAT_MONTHS = 120

interface Schedule {
  dueDate: string
  /** Giorno del mese scelto all'inizio: dopo il 28 febbraio, il 31 torna a essere il 31 */
  dueDay: number
  repeatMonths: number
}

type Estimate = Schedule & { amountCents: number }

const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

function dateAt(index: number, day: number): string {
  const [year, month] = [Math.floor(index / 12), index % 12 + 1]
  return `${monthRange(year, month).from.slice(0, 8)}${String(Math.min(day, daysInMonth(year, month))).padStart(2, '0')}`
}

/** @returns Null se non si ripete */
export const nextDueDate = ({ dueDate, dueDay, repeatMonths }: Schedule): string | null =>
  repeatMonths > 0 ? dateAt(monthIndex(dueDate) + repeatMonths, dueDay) : null

/** Totale delle scadenze da oggi a un anno, comprese quelle passate e mai confermate. */
export function yearlyTotal(items: Estimate[], today: string): number {
  const end = dateAt(monthIndex(today) + 12, Number(today.slice(8)))
  let total = 0

  for (const item of items)
    for (let dueDate: string | null = item.dueDate; dueDate !== null && dueDate < end; dueDate = nextDueDate({ ...item, dueDate }))
      total += item.amountCents

  return total
}

/** Mesi tra due date, senza contare i giorni. */
export const monthsBetween = (from: string, to: string): number => monthIndex(to) - monthIndex(from)

/**
 * Quanto mettere da parte questo mese: l'importo diviso per i mesi tra l'inizio e la scadenza, arrotondato all'euro
 * successivo. Resta uguale fino alla scadenza, quando la somma è pronta. Le spese mensili si pagano comunque ogni mese.
 */
export function monthlyShare({ amountCents, dueDate, repeatMonths, savingFrom }: Estimate & { savingFrom: string }, today: string): number {
  const months = Math.max(1, monthsBetween(savingFrom, dueDate))

  if (repeatMonths === 1 || dueDate < today || monthsBetween(savingFrom, today) >= months)
    return 0

  return Math.min(amountCents, Math.ceil(amountCents / months / 100) * 100)
}

/** ID della spesa nata da una scadenza: se due dispositivi la confermano offline, la spesa resta una sola. */
export const paymentId = (plannedId: string, dueDate: string): string =>
  scopedId(plannedId, `00000000-0000-4000-8000-0000${dueDate.replaceAll('-', '')}`)
