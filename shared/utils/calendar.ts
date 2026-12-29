import { daysInMonth, monthRange } from './date'

export interface Month {
  year: number
  /** Da 1 a 12 */
  month: number
}

export function addMonths({ year, month }: Month, amount: number): Month {
  const index = year * 12 + month - 1 + amount
  return { year: Math.floor(index / 12), month: index % 12 + 1 }
}

export const monthOf = (date: string): Month => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) })

export const monthKey = ({ year, month }: Month) => monthRange(year, month).from.slice(0, 7)

/** Data a mezzogiorno, da usare solo per la formattazione. */
export const isoToDate = (date: string) => new Date(`${date}T12:00:00`)

export function monthDays({ year, month }: Month): string[] {
  return Array.from({ length: daysInMonth(year, month) }, (_, index) => `${monthKey({ year, month })}-${String(index + 1).padStart(2, '0')}`)
}

/** Caselle vuote prima del primo giorno, con la settimana che inizia di lunedì. */
export const leadingDays = (month: Month) => (isoToDate(`${monthKey(month)}-01`).getDay() + 6) % 7

/**
 * Intensità da 0 a 4 rispetto al giorno più costoso. La radice quadrata
 * evita che una sola spesa grande renda invisibili tutte le altre.
 */
export const heatLevel = (cents: number, maximum: number) =>
  cents <= 0 || maximum <= 0 ? 0 : Math.max(1, Math.ceil(Math.sqrt(cents / maximum) * 4))
