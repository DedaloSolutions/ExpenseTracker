import { describe, expect, it } from 'vitest'
import { searchCategories, shortlistCategories } from '#shared/utils/category-choice'

const list = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `c${index}`, name: `Categoria ${index}` }))
const ids = (categories: Array<{ id: string }>) => categories.map(({ id }) => id)

describe('scelta della categoria', () => {
  it('mostra tutte le categorie se ci stanno', () => {
    expect(shortlistCategories(list(8), new Map())).toHaveLength(8)
  })

  it('altrimenti propone le più usate, nell\'ordine di partenza', () => {
    const usage = new Map([['c11', 9], ['c9', 3]])
    expect(ids(shortlistCategories(list(12), usage))).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c9', 'c11'])
  })

  it('tiene sempre visibile quella scelta', () => {
    const usage = new Map(list(7).map(({ id }) => [id, 5]))
    expect(ids(shortlistCategories(list(12), usage, 'c10'))).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c10'])
  })

  it('cerca senza badare ad accenti e maiuscole', () => {
    const categories = [{ name: 'Caffè' }, { name: 'Casa' }]
    expect(searchCategories(categories, ' CAFFE')).toEqual([{ name: 'Caffè' }])
    expect(searchCategories(categories, '')).toHaveLength(2)
  })
})
