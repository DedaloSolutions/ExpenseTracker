export interface DateRange {
  from: string
  to: string
}

const pad = (value: number) => String(value).padStart(2, '0')

/** Giorno locale di una data, senza passare dall'UTC. */
export function toIsoDate(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Verifica formato ed esistenza del giorno: 2025-02-30 non è valido. */
export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)

  if (!match)
    return false

  const [year, month, day] = match.slice(1).map(Number) as [number, number, number]

  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
}

/** @param month Mese da 1 a 12 */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Primo e ultimo giorno del mese, estremi inclusi. */
export function monthRange(year: number, month: number): DateRange {
  const prefix = `${String(year).padStart(4, '0')}-${pad(month)}`

  return { from: `${prefix}-01`, to: `${prefix}-${pad(daysInMonth(year, month))}` }
}
