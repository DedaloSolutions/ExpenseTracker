import type { DailyTotal } from '../types/entities'
import { addMonths, monthKey, monthOf, type Month } from './calendar'
import { daysInMonth, type DateRange } from './date'

const MINIMUM_DAY = 5
const MINIMUM_EXPENSES = 3
const MINIMUM_MONTHS = 2
/** Oltre questa variazione la percentuale non dice più nulla di utile. */
const MAXIMUM_PERCENT = 300

function sum(daily: DailyTotal[], { from, to }: DateRange) {
  return daily
    .filter(({ date }) => date >= from && date <= to)
    .reduce((result, { totalCents, count }) => ({ cents: result.cents + totalCents, count: result.count + count }), { cents: 0, count: 0 })
}

const range = (month: Month, from: number, to: number): DateRange => {
  const last = daysInMonth(month.year, month.month)
  const day = (value: number) => `${monthKey(month)}-${String(Math.min(value, last)).padStart(2, '0')}`
  return { from: day(from), to: day(to) }
}

/** @returns Null se uno dei due periodi ha troppe poche spese per un confronto onesto */
function changePercent(daily: DailyTotal[], current: DateRange, previous: DateRange): number | null {
  const [now, before] = [sum(daily, current), sum(daily, previous)]

  if (now.count < MINIMUM_EXPENSES || before.count < MINIMUM_EXPENSES || before.cents === 0)
    return null

  const percent = Math.round((now.cents - before.cents) / before.cents * 100)
  return Math.abs(percent) > MAXIMUM_PERCENT ? null : percent
}

/**
 * Confronto con il mese precedente. Per il mese in corso considera gli stessi giorni:
 * confrontare dieci giorni con un mese intero farebbe sempre sembrare di aver risparmiato.
 */
export function compareMonth(daily: DailyTotal[], month: Month, today: string): { percent: number, partial: boolean } | null {
  const partial = monthKey(month) === today.slice(0, 7)
  const day = partial ? Number(today.slice(8)) : 31

  if (month.year * 12 + month.month > monthIndex(today) || (partial && day < MINIMUM_DAY))
    return null

  const percent = changePercent(daily, range(month, 1, day), range(addMonths(month, -1), 1, day))
  return percent === null ? null : { percent, partial }
}

/** Confronto con l'anno precedente, con lo stesso criterio. */
export function compareYear(daily: DailyTotal[], year: number, today: string): { percent: number, partial: boolean } | null {
  const partial = today.startsWith(`${year}-`)
  const end = partial ? today.slice(5) : '12-31'

  if (year > Number(today.slice(0, 4)) || (partial && end < '02-01'))
    return null

  const period = (value: number) => ({ from: `${value}-01-01`, to: `${value}-${end}` })
  const percent = changePercent(daily, period(year), period(year - 1))
  return percent === null ? null : { percent, partial }
}

/**
 * Stima di fine mese: quanto speso finora più quanto si spende di solito nei giorni rimanenti.
 * Moltiplicare la media giornaliera sbaglierebbe di molto con un affitto pagato il primo del mese.
 */
export function forecastMonth(daily: DailyTotal[], today: string): number | null {
  const month = monthOf(today)
  const day = Number(today.slice(8))
  const current = sum(daily, range(month, 1, day))

  if (day < MINIMUM_DAY || day >= daysInMonth(month.year, month.month) || current.count < MINIMUM_EXPENSES)
    return null

  const history = [1, 2, 3]
    .map(offset => addMonths(month, -offset))
    .filter(previous => sum(daily, range(previous, 1, 31)).count >= MINIMUM_EXPENSES)

  if (history.length < MINIMUM_MONTHS)
    return null

  const remaining = history.reduce((total, previous) =>
    total + (day < daysInMonth(previous.year, previous.month) ? sum(daily, range(previous, day + 1, 31)).cents : 0), 0)

  return current.cents + Math.round(remaining / history.length)
}

function monthIndex(date: string) {
  const { year, month } = monthOf(date)
  return year * 12 + month
}
