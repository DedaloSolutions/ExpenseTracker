import { describe, expect, it } from 'vitest'
import { dragSheet, releaseSheet } from '#shared/utils/sheet'

const limits = { natural: 400, full: 800 }
const release = (delta: number, velocity = 0, isExpanded = false, size = limits) =>
  releaseSheet(dragSheet(delta, isExpanded, size), velocity, isExpanded, size)

describe('pannello trascinabile', () => {
  it('segue il dito: in alto cresce, in basso scende', () => {
    expect(dragSheet(-100, false, limits)).toEqual({ height: 500, offset: 0 })
    expect(dragSheet(-900, false, limits)).toEqual({ height: 800, offset: 0 })
    expect(dragSheet(80, false, limits)).toEqual({ height: 400, offset: 80 })
    expect(dragSheet(450, true, limits)).toEqual({ height: 400, offset: 50 })
  })

  it('si chiude, si ingrandisce o torna al suo posto', () => {
    expect([release(60), release(130), release(20, 1), release(200, -1)]).toEqual(['natural', 'closed', 'closed', 'natural'])
    expect([release(-60), release(-150), release(-20, -1)]).toEqual(['natural', 'full', 'full'])
    expect([release(50, 0, true), release(150, 0, true), release(20, 1, true), release(600, 0, true)]).toEqual(['full', 'natural', 'natural', 'closed'])
  })

  it('una conferma non si ingrandisce', () => {
    expect(release(-200, -1, false, { natural: 400, full: 400 })).toBe('natural')
  })
})
