import { beforeEach, describe, expect, it } from 'vitest'
import { loadCols, pageOf, saveCols, sortBy, useListView } from './listView'

describe('lists as a table (ADR-183)', () => {
  beforeEach(() => localStorage.clear())

  it('sorts numbers as numbers and keeps empty ones last both ways', () => {
    const rows = [{ v: 10 }, { v: null }, { v: 9 }, { v: 100 }]
    expect(sortBy(rows, (r) => r.v, true).map((r) => r.v)).toEqual([9, 10, 100, null])
    expect(sortBy(rows, (r) => r.v, false).map((r) => r.v)).toEqual([100, 10, 9, null])
    expect(sortBy([{ v: 'S-10' }, { v: 'S-9' }], (r) => r.v, true).map((r) => r.v)).toEqual(['S-9', 'S-10'])
  })

  it('gives one page, never an empty one past the end', () => {
    const rows = Array.from({ length: 60 }, (_, i) => i)
    expect(pageOf(rows, 1, 25)).toMatchObject({ page: 1, pages: 3, from: 25 })
    expect(pageOf(rows, 9, 25).rows).toEqual(rows.slice(50))
    expect(pageOf(rows, 4, 0).rows).toHaveLength(60)
  })

  it('remembers the ticked columns of each list and survives broken storage', () => {
    saveCols('sales', { city: true, paid: false })
    expect(loadCols('sales')).toEqual({ city: true, paid: false })
    expect(loadCols('khata')).toEqual({})
    localStorage.setItem('lists.cols.khata', '[broken')
    expect(loadCols('khata')).toEqual({})
  })

  it('takes the stock list along, but leaves its grid alone when cards are picked', () => {
    useListView.getState().setMode('table')
    expect(localStorage.getItem('stock.view')).toBe('table')
    useListView.getState().setMode('cards')
    expect(localStorage.getItem('stock.view')).toBe('cards')
    localStorage.setItem('stock.view', 'grid')
    useListView.getState().setMode('cards')
    expect(localStorage.getItem('stock.view')).toBe('grid')
  })
})
