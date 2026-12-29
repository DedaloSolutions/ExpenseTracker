import initSqlJs from 'sql.js'
import { expect, it } from 'vitest'
import { createRepositories } from '~/database'
import { createDatabase } from '~/database/database'
import { openSqlJs } from '~/database/drivers/sqljs'
import { migrate } from '~/database/migrations'
import { createDemoBackup } from '~/demo/data'
import { resetDemo } from '~/demo/reset'
import { toIsoDate } from '#shared/utils/date'

it('i dati della demo sono sempre gli stessi e arrivano fino a oggi', () => {
  // Il 31 e il primo del mese sono i giorni in cui è più facile sbagliare
  for (const now of [new Date(2026, 11, 31, 9), new Date(2027, 2, 1, 9)]) {
    const content = createDemoBackup(now, 'it')
    expect(createDemoBackup(now, 'it')).toBe(content)

    const dates = JSON.parse(content).spaces[0].expenses.map(({ date }: { date: string }) => date).sort()
    expect(dates.at(-1)).toBe(toIsoDate(now))
    expect(new Set(dates.map((date: string) => date.slice(0, 7))).size).toBe(14)
  }
})

it('ripristinare la demo toglie ciò che è stato aggiunto', async () => {
  const database = createDatabase(await openSqlJs(await initSqlJs()))
  await migrate(database)
  const { categories, spaces } = createRepositories(database)

  await resetDemo(database, 'en')
  const before = await categories.list()
  const [personal, home] = await spaces.list()
  expect([personal!.name, home!.name]).toEqual(['', 'Home'])

  await categories.create(personal!.id, { name: 'Extra', color: 'teal', icon: 'tag' })
  await resetDemo(database, 'en')
  expect((await categories.list()).map(({ name }) => name)).toEqual(before.map(({ name }) => name))
  expect(await spaces.list()).toHaveLength(2)
})
