import { describe, it, expect } from 'vitest'
import {
  localDate, startOfMonth, addMonths, addYears, yearOfMonth,
  previousAvailable, nextAvailable, landingMonth,
} from '../src/lib/periods'
import { computeTotals } from '../src/lib/budgetTotals'

describe('month arithmetic', () => {
  it('crosses year boundaries both ways', () => {
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01')
    expect(addMonths('2027-01-01', -1)).toBe('2026-12-01')
    expect(addMonths('2026-01-01', -13)).toBe('2024-12-01')
    expect(addYears('2026-01-01', 1)).toBe('2027-01-01')
    expect(yearOfMonth('2026-12-01')).toBe('2026-01-01')
  })
  it('uses the calendar date the user sees, at any hour', () => {
    expect(localDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
    expect(startOfMonth(new Date(2026, 11, 1, 20, 0))).toBe('2026-12-01')
    expect(startOfMonth(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01')
  })
})

describe('a user who skipped a month', () => {
  // Opened the app in October, then not again until December.
  const months = ['2026-12-01', '2026-10-01', '2026-09-01', '2026-08-01']
  it('can still step back over the gap', () => {
    expect(previousAvailable(months, '2026-12-01')).toBe('2026-10-01')
    expect(nextAvailable(months, '2026-10-01')).toBe('2026-12-01')
    expect(previousAvailable(months, '2026-08-01')).toBeNull()
  })
  it('lands on the last month with activity', () => {
    expect(landingMonth(months, new Set(['2026-08-01', '2026-09-01']), 'x')).toBe('2026-09-01')
    expect(landingMonth(months, new Set(['2026-12-01', '2026-09-01']), 'x')).toBe('2026-12-01')
    expect(landingMonth(months, new Set(), 'x')).toBe('2026-12-01')
    expect(landingMonth([], new Set(), '2026-12-01')).toBe('2026-12-01')
  })
})

describe('totals', () => {
  const categories = [{ id: 'c' }, { id: 'sys', is_system: true }]
  const row = (budgeted, actual, extra = {}) => ({ budgeted, actual, category_id: 'c', ...extra })
  const base = { income: [row(2000, 2000)], monthly: [row(1100, 1500)], categories }

  it("keep using the viewed month's own year after a new year opens", () => {
    const year2026 = [row(1200, 1200)]
    const year2027 = [row(1200, 0)]
    const before = computeTotals({ ...base, annual: year2026, annualForMonth: year2026 })
    const after  = computeTotals({ ...base, annual: year2027, annualForMonth: year2026 })
    expect(before.actualExpenses).toBe(1600)
    expect(after.actualExpenses).toBe(1600)
    expect(after.netActual).toBe(before.netActual)
  })
  it('leave out transfers and switched-off rows', () => {
    const t = computeTotals({ ...base, annual: [], annualForMonth: [],
      monthly: [row(100, 100), row(50, 999, { category_id: 'sys' }), row(50, 50, { enabled: false })] })
    expect(t.actualMonthly).toBe(100)
    expect(t.disabledMonthly).toBe(1)
  })
})
