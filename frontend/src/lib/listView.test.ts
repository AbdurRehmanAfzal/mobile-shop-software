import { beforeEach, describe, expect, it } from 'vitest'
import { fitCols, loadCols, loadSort, pageOf, saveCols, saveSort, sortBy, useListView } from './listView'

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

describe('a table that fits (ADR-185)', () => {
  const cols = [{ key: 'phone', rank: 3, width: 100 }, { key: 'city', rank: 3, width: 60 }, { key: 'get', rank: 1, width: 90 }, { key: 'give', rank: 1, width: 90 }]
  it('keeps everything when there is room, and money first when there is not', () => {
    expect([...fitCols(cols, 400)].sort()).toEqual(['city', 'get', 'give', 'phone'])
    expect([...fitCols(cols, 200)].sort()).toEqual(['get', 'give'])
    expect([...fitCols(cols, 250)].sort()).toEqual(['city', 'get', 'give'])
    expect(fitCols(cols, 20).size).toBe(0)
  })
})

describe('every list sorted, cards too (shopkeepers 2026-12-23)', () => {
  beforeEach(() => localStorage.clear())

  it('remembers each list\'s order apart, forgets it when taken off, survives broken storage', () => {
    saveSort('sales', { key: 'total', up: false })
    expect(loadSort('sales')).toEqual({ key: 'total', up: false })
    expect(loadSort('khata')).toBeNull()
    saveSort('sales', null)
    expect(loadSort('sales')).toBeNull()
    localStorage.setItem('lists.sort.khata', '{"key":1}')
    expect(loadSort('khata')).toBeNull()
    localStorage.setItem('lists.sort.khata', '[broken')
    expect(loadSort('khata')).toBeNull()
  })
})
