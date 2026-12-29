import initSqlJs from 'sql.js'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRepositories, type Repositories } from '~/database'
import { createDatabase } from '~/database/database'
import { openSqlJs } from '~/database/drivers/sqljs'
import { migrate } from '~/database/migrations'
import { toIsoDate } from '#shared/utils/date'
import { monthlyShare, nextDueDate, yearlyTotal } from '#shared/utils/planned'

const item = (dueDate: string, repeatMonths: number, amountCents = 1200) =>
  ({ dueDate, repeatMonths, amountCents, dueDay: Number(dueDate.slice(8)) })

describe('scadenze', () => {
  it('a fine mese non slittano', () => {
    const dates = ['2027-01-31']
    for (let count = 0; count < 3; count++)
      dates.push(nextDueDate({ ...item(dates.at(-1)!, 1), dueDay: 31 })!)
    expect(dates).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
    expect(nextDueDate(item('2028-02-29', 12))).toBe('2029-02-28')
    expect(nextDueDate(item('2027-12-15', 6))).toBe('2028-06-15')
    expect(nextDueDate(item('2027-12-15', 0))).toBeNull()
  })

  it('il totale dell\'anno conta ogni ripetizione, comprese quelle da confermare', () => {
    const today = '2027-03-10'
    expect(yearlyTotal([item('2027-03-10', 1)], today)).toBe(12 * 1200)
    expect(yearlyTotal([item('2027-02-10', 1)], today)).toBe(13 * 1200)
    expect(yearlyTotal([item('2027-06-01', 6), item('2028-03-09', 12), item('2028-03-10', 0)], today)).toBe(3 * 1200)
  })

  it('la quota divide l\'importo per i mesi che mancano, e resta uguale fino alla scadenza', () => {
    const august = { ...item('2027-08-10', 12, 40000), savingFrom: '2026-12-29' }
    const shares = (start: object, ...days: string[]) => days.map(today => monthlyShare({ ...august, ...start }, today))

    expect(shares({}, '2026-12-29', '2027-01-01', '2027-07-31')).toEqual([5000, 5000, 5000])
    // Ad agosto la somma è pronta, anche se il pagamento tarda
    expect(shares({}, '2027-08-01', '2027-10-01')).toEqual([0, 0])
    // Pagata a luglio, ad agosto o a settembre: cambia il tempo che manca alla prossima
    const next = { dueDate: '2028-08-10', amountCents: 42900 }
    expect(['2027-07-20', '2027-08-10', '2027-09-05'].map(savingFrom => shares({ ...next, savingFrom }, '2027-10-01')[0])).toEqual([3300, 3600, 3900])
    // Scade nel mese in cui è stata aggiunta: serve subito tutta
    expect(shares({ dueDate: '2026-12-31', amountCents: 18640 }, '2026-12-29', '2027-01-01')).toEqual([18640, 0])
    // Già scaduta: è da pagare, non da mettere da parte
    expect(shares({ dueDate: '2026-12-20' }, '2026-12-29')).toEqual([0])
    expect(shares({ repeatMonths: 1 }, '2026-12-29')).toEqual([0])
  })
})

describe('pagamento', () => {
  let repositories: Repositories
  let spaceId: string
  let categoryId: string
  const year = { from: '2027-01-01', to: '2028-12-31' }
  const expenses = async () => (await repositories.expenses.list({ spaceId, ...year })).map(({ date, amountCents, note }) => [date, amountCents, note])
  const planned = async () => (await repositories.planned.list(spaceId)).map(({ dueDate, amountCents }) => [dueDate, amountCents])

  beforeEach(async () => {
    const database = createDatabase(await openSqlJs(await initSqlJs()))
    await migrate(database)
    repositories = createRepositories(database)
    spaceId = (await repositories.spaces.list())[0]!.id
    categoryId = (await repositories.categories.create(spaceId, { name: 'Auto', color: 'red', icon: 'car' })).id
  })

  it('prima non conta nei totali, poi crea la spesa e la scadenza successiva', async () => {
    const insurance = await repositories.planned.create({ name: ' Assicurazione ', amountCents: 48000, categoryId, dueDate: '2027-03-15', repeatMonths: 12 })
    expect(await repositories.expenses.totalsByDay({ spaceId, ...year })).toEqual([])

    // Pagare, annullare e pagare di nuovo non lascia doppioni
    for (let round = 0; round < 2; round++) {
      const { id } = await repositories.planned.pay(insurance, { date: '2027-03-12', amountCents: 51000 })
      expect(await expenses()).toEqual([['2027-03-12', 51000, 'Assicurazione']])
      expect(await planned()).toEqual([['2028-03-15', 51000]])
      // Si ricomincia a mettere da parte da quando si è pagato
      expect(await repositories.planned.list(spaceId)).toMatchObject([{ savingFrom: '2027-03-12' }])
      await expect(repositories.planned.pay(insurance, { date: '2027-03-12', amountCents: 1 })).rejects.toThrow('Already paid')

      await repositories.planned.revertPayment(insurance, id)
      expect(await expenses()).toEqual([])
      expect(await repositories.planned.list(spaceId)).toEqual([{ ...insurance, updatedAt: expect.any(Number) }])
      expect(insurance.savingFrom).toBe(toIsoDate(new Date()))
    }
  })

  it('se non si ripete sparisce dopo il pagamento, e annullando ritorna', async () => {
    const boots = await repositories.planned.create({ name: 'Gomme', amountCents: 300, categoryId, dueDate: '2027-04-01', repeatMonths: 0 })
    const { id } = await repositories.planned.pay(boots, { date: '2027-04-01', amountCents: 300 })
    expect(await planned()).toEqual([])
    await repositories.planned.revertPayment(boots, id)
    expect(await planned()).toEqual([['2027-04-01', 300]])
  })

  it('ogni scadenza crea una spesa diversa, sempre nel giorno scelto', async () => {
    await repositories.planned.create({ name: 'Affitto', amountCents: 5, categoryId, dueDate: '2027-01-31', repeatMonths: 1 })
    for (let round = 0; round < 3; round++) {
      const [rent] = await repositories.planned.list(spaceId)
      await repositories.planned.pay(rent!, { date: rent!.dueDate, amountCents: 5 })
    }
    expect((await expenses()).map(([date]) => date)).toEqual(['2027-03-31', '2027-02-28', '2027-01-31'])

    // Modificare il nome non fa dimenticare il 31, cambiare la data sì
    const [rent] = await repositories.planned.list(spaceId)
    expect(rent).toMatchObject({ dueDate: '2027-04-30', dueDay: 31 })
    expect(await repositories.planned.update(rent!.id, { ...rent!, name: 'Casa' })).toMatchObject({ dueDay: 31 })
    expect(await repositories.planned.update(rent!.id, { ...rent!, dueDate: '2027-05-10' })).toMatchObject({ dueDay: 10 })
  })

  it('segue la categoria quando le sue spese vengono spostate', async () => {
    const other = await repositories.categories.create(spaceId, { name: 'Trasporti', color: 'blue', icon: 'car' })
    await repositories.planned.create({ name: 'Bollo', amountCents: 5, categoryId, dueDate: '2027-01-31', repeatMonths: 12 })
    await repositories.categories.remove(categoryId, { moveExpensesTo: other.id })
    expect(await repositories.planned.list(spaceId)).toMatchObject([{ categoryId: other.id }])
  })
})
