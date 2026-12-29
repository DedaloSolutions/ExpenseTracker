import { describe, expect, it } from 'vitest'
import { amountToText, parseAmount, pressAmountKey, type AmountKey } from '#shared/utils/amount-input'
import { addMonths, heatLevel, leadingDays, monthDays } from '#shared/utils/calendar'
import { compareMonth, compareYear, forecastMonth } from '#shared/utils/insights'
import { createPairingLink, parsePairingLink, parseServerUrl } from '#shared/utils/server-url'
import { createAttemptLimiter } from '../../server/utils/rate-limit'

const type = (keys: string) => [...keys].reduce((text, key) => pressAmountKey(text, (key === '<' ? 'backspace' : key) as AmountKey), '')

describe('importo', () => {
  it('accetta solo importi scrivibili', () => {
    expect(type('12,505')).toBe('12,50')
    expect(type(',5')).toBe('0,5')
    expect(type('007')).toBe('7')
    expect(type('1,,2')).toBe('1,2')
    expect(type('12<<<')).toBe('')
    expect(type('123456789')).toBe('1234567')
  })

  it('converte in centesimi senza errori di arrotondamento', () => {
    expect(parseAmount('1,1')).toBe(110)
    expect(parseAmount('19.99')).toBe(1999)
    expect(parseAmount('0,')).toBe(0)
    for (const invalid of ['', '1,234', '-1', '1.000,50', 'abc'])
      expect(parseAmount(invalid)).toBeNull()
    expect(amountToText(1205)).toBe('12,05')
  })
})

describe('calendario', () => {
  it('passa correttamente da un anno all\'altro', () => {
    expect(addMonths({ year: 2025, month: 12 }, 1)).toEqual({ year: 2026, month: 1 })
    expect(addMonths({ year: 2025, month: 1 }, -1)).toEqual({ year: 2024, month: 12 })
  })

  it('inizia la settimana di lunedì', () => {
    expect(leadingDays({ year: 2025, month: 9 })).toBe(0)
    expect(leadingDays({ year: 2025, month: 6 })).toBe(6)
    expect(monthDays({ year: 2024, month: 2 }).at(-1)).toBe('2024-02-29')
  })

  it('assegna l\'intensità', () => {
    expect([0, 1, 10_000].map(cents => heatLevel(cents, 10_000))).toEqual([0, 1, 4])
    expect(heatLevel(0, 0)).toBe(0)
  })
})

describe('frasi riassuntive', () => {
  /** Ogni mese: 800 € il primo giorno, poi 10 € nei giorni indicati. */
  const months = (...list: string[]) => list.flatMap(month => [
    { date: `${month}-01`, totalCents: 80_000, count: 1 },
    ...['05', '08', '20', '25'].map(day => ({ date: `${month}-${day}`, totalCents: 1000, count: 1 }))
  ])

  it('confronta gli stessi giorni quando il mese è in corso', () => {
    const daily = months('2025-02', '2025-03').filter(({ date }) => date <= '2025-03-10')
    expect(compareMonth(daily, { year: 2025, month: 3 }, '2025-03-10')).toEqual({ percent: 0, partial: true })
  })

  it('confronta i mesi interi quando sono conclusi', () => {
    const daily = [...months('2025-02', '2025-03'), { date: '2025-03-30', totalCents: 42_000, count: 1 }]
    expect(compareMonth(daily, { year: 2025, month: 3 }, '2025-06-10')).toEqual({ percent: 50, partial: false })
  })

  it('tace se i dati non bastano', () => {
    const daily = months('2025-03')
    expect(compareMonth(daily, { year: 2025, month: 3 }, '2025-03-10')).toBeNull()
    expect(compareMonth(months('2025-02', '2025-03'), { year: 2025, month: 3 }, '2025-03-02')).toBeNull()
    expect(compareMonth(months('2025-03', '2025-04'), { year: 2025, month: 5 }, '2025-04-20')).toBeNull()
    expect(forecastMonth(months('2025-02', '2025-03'), '2025-03-10')).toBeNull()
  })

  it('non moltiplica l\'affitto nella stima di fine mese', () => {
    const daily = months('2025-01', '2025-02', '2025-03').filter(({ date }) => date <= '2025-03-10')
    expect(forecastMonth(daily, '2025-03-10')).toBe(84_000)
  })

  it('confronta gli anni', () => {
    const daily = [...months('2024-01', '2024-02'), ...months('2025-01')]
    expect(compareYear(daily, 2025, '2026-01-10')).toEqual({ percent: -50, partial: false })
    expect(compareYear(daily, 2025, '2025-01-20')).toBeNull()
  })
})

describe('indirizzo del server', () => {
  it('accetta HTTP solo nella rete di casa', () => {
    expect(parseServerUrl('spese.example.com/')).toBe('https://spese.example.com')
    expect(parseServerUrl('http://192.168.1.10:3000/settings')).toBe('http://192.168.1.10:3000')
    expect(parseServerUrl('http://casa.local')).toBe('http://casa.local')
    expect(parseServerUrl('http://spese.lan')).toBe('http://spese.lan')
    for (const invalid of ['http://example.com', 'http://lan.example.com', 'http://172.32.0.1', 'http://10.example.com', 'ftp://a.it', 'https://a:b@c.it', ''])
      expect(parseServerUrl(invalid)).toBeNull()
  })

  it('legge il contenuto del QR', () => {
    expect(parsePairingLink(createPairingLink('https://a.it', 'ABC234'))).toEqual({ url: 'https://a.it', code: 'ABC234' })
    expect(parsePairingLink('https://a.it')).toBeNull()
    expect(parsePairingLink('http://example.com/settings#pair=ABC')).toBeNull()
  })
})

it('blocca i tentativi a raffica e poi li riammette', () => {
  let now = 0
  const limiter = createAttemptLimiter(2, 100, () => now)
  limiter.fail('a')
  limiter.fail('a')
  expect(limiter.isBlocked('a')).toBe(true)
  expect(limiter.isBlocked('b')).toBe(false)
  now = 101
  expect(limiter.isBlocked('a')).toBe(false)
})
