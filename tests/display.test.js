import { describe, it, expect } from 'vitest'
import { fmt } from '../src/lib/format'
import { budgetUse } from '../src/lib/budgetTotals'

describe('amounts', () => {
  it('a shortfall shows its minus sign', () => {
    expect(fmt(-500)).toBe('-$500.00')
    expect(fmt(500)).toBe('$500.00')
    expect(fmt(500, { sign: true })).toBe('+$500.00')
    expect(fmt(-1234.5, { sign: true })).toBe('-$1,234.50')
  })
  it('nothing is just nothing', () => {
    for (const n of [0, null, undefined, -0.001]) expect(fmt(n, { sign: true })).toBe('$0.00')
  })
})

describe('budget bars', () => {
  it('report how far over, while the bar stays in its box', () => {
    expect(budgetUse(900, 500)).toEqual({ pct: 180, over: true, barWidth: 100 })
    expect(budgetUse(500, 500)).toEqual({ pct: 100, over: false, barWidth: 100 })
  })
  it('spending with no budget is over, not 0%', () => {
    expect(budgetUse(40, 0)).toEqual({ pct: null, over: true, barWidth: 100 })
  })
  it('a net refund does not draw a negative bar', () => {
    expect(budgetUse(-20, 100)).toEqual({ pct: -20, over: false, barWidth: 0 })
  })
})
