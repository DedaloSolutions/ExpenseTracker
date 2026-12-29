import { describe, expect, it } from 'vitest'
import { isIsoDate, monthRange, toIsoDate } from '#shared/utils/date'
import { formatMoney } from '#shared/utils/money'

describe('date', () => {
  it('usa il giorno locale anche subito dopo mezzanotte', () => {
    expect(toIsoDate(new Date(2025, 2, 1, 0, 5))).toBe('2025-03-01')
    expect(toIsoDate(new Date(2025, 11, 31, 23, 59))).toBe('2025-12-31')
  })

  it('riconosce i giorni inesistenti', () => {
    expect(isIsoDate('2024-02-29')).toBe(true)
    expect(isIsoDate('2025-02-29')).toBe(false)
    expect(isIsoDate('2025-13-01')).toBe(false)
    expect(isIsoDate('2025-3-1')).toBe(false)
  })

  it('calcola gli estremi del mese', () => {
    expect(monthRange(2024, 2)).toEqual({ from: '2024-02-01', to: '2024-02-29' })
    expect(monthRange(2025, 12)).toEqual({ from: '2025-12-01', to: '2025-12-31' })
  })
})

describe('importi', () => {
  it('formatta in base alla lingua', () => {
    expect(formatMoney(123456, 'it-IT').replace(/\s/g, ' ')).toBe('1.234,56 €')
    expect(formatMoney(5, 'en-GB')).toBe('€0.05')
  })
})
