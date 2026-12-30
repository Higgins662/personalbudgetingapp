import { describe, it, expect } from 'vitest'
import { monthsCovered, suggestBudget, buildPlan } from '../src/lib/setupPlan'
import { groupByPayee, tagLikelyIncome } from '../src/lib/transactionAnalysis'
import { matchIncome } from '../src/lib/incomeMatch'
import { overspend } from '../src/lib/budgetTotals'

const colMap = { dateCol: 'Date', descCol: 'Description', amountCol: 'Amount', creditCol: '', amountSign: 'negative' }
const account = (name, ...rows) => ({ name, colMap, transactions: rows.map(([date, description, amount]) => ({ date, description, amount })) })
const categories = [
  { id: 'rent', name: 'Mortgage/Rent' }, { id: 'food', name: 'Food & Groceries' },
  { id: 'subs', name: 'Subscriptions/Memberships' }, { id: 'xfer', name: 'Transfers & Payments', is_system: true },
]
const monthly = (n, day, description, amount) =>
  Array.from({ length: n }, (_, i) => [`2026-${String(i + 1).padStart(2, '0')}-${day}`, description, amount])
const byName = s => Object.fromEntries(s.spending.map(x => [x.category.name, x.budget]))

describe('suggested budget', () => {
  it('averages each account over its own history', () => {
    // One month of checking next to a year of card statements
    const accounts = [
      account('Checking', ['2026-12-01', 'LANDLORD', -1500], ['2026-12-31', 'OPENING', -0.01]),
      account('Card', ...monthly(12, '01', 'GROCER', -400), ['2026-12-31', 'OTHER', -1]),
    ]
    const s = suggestBudget({ accounts, categories, assignments: { LANDLORD: 'rent', GROCER: 'food' } })
    expect(byName(s)['Mortgage/Rent']).toBe(1473) // was 125
    expect(byName(s)['Food & Groceries']).toBe(400)
  })
  it('counts bills and pay by how often they come, not by days between them', () => {
    const accounts = [account('Checking', ['2026-11-02', 'LANDLORD', -1500], ['2026-12-02', 'LANDLORD', -1500], ['2026-12-18', 'GROCER', -94],
      ['2026-11-06', 'ACME PAYROLL', 2000], ['2026-11-20', 'ACME PAYROLL', 2000], ['2026-12-04', 'ACME PAYROLL', 2000], ['2026-12-18', 'ACME PAYROLL', 2000])]
    const s = suggestBudget({ accounts, categories, assignments: { LANDLORD: 'rent', GROCER: 'food' }, incomeSelections: { 'ACME PAYROLL': { checked: true, label: 'Pay' } } })
    expect(byName(s)['Mortgage/Rent']).toBe(1500) // 3000 over 47 days would be 1943
    expect(Math.round(s.income[0].actual)).toBe(4333) // 26 paychecks a year
    expect(byName(s)['Food & Groceries']).toBe(61)
  })
  it('stops counting a bill that has stopped', () => {
    const accounts = [account('Card', ['2026-01-05', 'STREAMER', -12], ['2026-02-05', 'STREAMER', -12], ['2026-12-31', 'GROCER', -1])]
    expect(byName(suggestBudget({ accounts, categories, assignments: { STREAMER: 'subs' } }))).toEqual({ 'Subscriptions/Memberships': 2 })
  })
  it('counts days inclusively and never less than a month', () => {
    expect(monthsCovered([{ date: '2026-01-01' }, { date: '2026-03-31' }])).toBeCloseTo(2.96, 2)
    expect(monthsCovered([{ date: '2026-01-01' }])).toBe(1)
    expect(monthsCovered([])).toBe(1)
  })
  it('keeps yearly costs out of the monthly budget', () => {
    const accounts = [account('Card', ['2026-01-05', 'STREAMER', -10], ['2026-01-10', 'CLUB', -240])]
    const s = suggestBudget({ accounts, categories, assignments: { STREAMER: 'subs', CLUB: 'subs' }, yearlyKeys: new Set(['CLUB']) })
    expect(byName(s)).toEqual({ 'Subscriptions/Memberships': 10 }) // was 250, plus 240 again as yearly
    expect(s.yearly.map(y => [y.label, y.budget])).toEqual([['CLUB', 240]])
  })
  it('budgets one renewal when the history shows two', () => {
    const accounts = [account('Card', ['2025-06-05', 'CLUB', -200], ['2026-06-05', 'CLUB', -240])]
    expect(suggestBudget({ accounts, categories, assignments: { CLUB: 'subs' }, yearlyKeys: new Set(['CLUB']) }).yearly[0].budget).toBe(240)
  })
  it('a savings target leaves the rent alone', () => {
    const accounts = [account('Card', ['2026-01-01', 'LANDLORD', -1500], ['2026-01-02', 'GROCER', -400])]
    const s = suggestBudget({ accounts, categories, assignments: { LANDLORD: 'rent', GROCER: 'food' }, savingsPct: 25 })
    expect(byName(s)).toEqual({ 'Mortgage/Rent': 1500, 'Food & Groceries': 300 })
  })
  it('takes refunds off, and leaves out card payments', () => {
    const accounts = [account('Card', ['2026-01-02', 'GROCER', -100], ['2026-01-03', 'GROCER', 30], ['2026-01-04', 'CARD AUTOPAY', -500])]
    const s = suggestBudget({ accounts, categories, assignments: { GROCER: 'food', 'CARD AUTOPAY': 'xfer' } })
    expect(byName(s)).toEqual({ 'Food & Groceries': 70 })
  })
  it('an amount typed by hand wins', () => {
    const accounts = [account('Card', ['2026-01-02', 'GROCER', -100])]
    expect(byName(suggestBudget({ accounts, categories, assignments: { GROCER: 'food' }, savingsPct: 50, budgetOverrides: { food: 0 } }))).toEqual({ 'Food & Groceries': 0 })
  })
})

describe('paychecks', () => {
  const pay = [['2026-01-02', 'ACME CORP PAYROLL 100001', 1000], ['2026-01-16', 'ACME CORP PAYROLL 100002 SAM DOE', 1000], ['2026-01-30', 'ACME CORP PAYROLL 100003', 1000]]
  const accounts = [account('Checking', ...pay)]
  const [group] = tagLikelyIncome(groupByPayee(accounts[0].transactions, 'credit'))

  it('are one source, however the bank numbers them', () => {
    expect(group).toMatchObject({ count: 3, likelyIncome: true })
  })
  it('stay linked when the source is renamed', () => {
    const plan = buildPlan({ month: '2026-01-01', accounts, categories, incomeSelections: { [group.key]: { checked: true, label: 'Day job' } } })
    expect(plan.income).toEqual([{ label: 'Day job', budgeted: 2167 }]) // every two weeks
    expect(plan.transactions.map(t => t.income)).toEqual([0, 0, 0])
  })
  it('a card recording its own payment is left out, not left over', () => {
    const plan = buildPlan({ month: '2026-01-01', categories, accounts: [account('Card', ['2026-01-05', 'AUTOPAY PAYMENT - THANK YOU', 500], ['2026-01-06', 'MOBILE DEPOSIT', 50])] })
    expect(plan.transactions.map(t => t.ignored)).toEqual([true, false])
  })
  it('two sources given one name become one', () => {
    const two = [account('Checking', ...pay, ['2026-01-09', 'OTHER CO PAYROLL', 500])]
    const incomeSelections = Object.fromEntries(groupByPayee(two[0].transactions, 'credit').map(g => [g.key, { checked: true, label: 'Salary' }]))
    expect(buildPlan({ month: '2026-01-01', accounts: two, categories, incomeSelections }).income).toEqual([{ label: 'Salary', budgeted: 2667 }])
  })
  it('a shop’s refunds are not guessed to be income', () => {
    const tx = account('Card', ['2026-01-02', 'SHOE SHOP', -900], ['2026-01-03', 'SHOE SHOP', 600]).transactions
    expect(tagLikelyIncome(groupByPayee(tx, 'credit'), tx)[0].likelyIncome).toBe(false)
  })
  it('next month’s import recognises them from last month', () => {
    const sources = [{ id: 'i1', label: 'Day job' }, { id: 'i2', label: 'Rental' }]
    const saved = [{ description: 'ACME CORP PAYROLL 100003', amount: 1000, matched_income_id: 'i1' }]
    const [a, b, c] = matchIncome([
      { description: 'ACME CORP PAYROLL 100004', amount: 1000 }, { description: 'MOBILE DEPOSIT', amount: 50 }, { description: 'GROCER', amount: -5 },
    ], sources, saved)
    expect([a.matched_income_id, b.matched_income_id, c.matched_income_id]).toEqual(['i1', undefined, undefined])
  })
})

it('overspend warnings use last month as it stands now', () => {
  expect(overspend({ actual: 130, budgeted: 100 })).toBe(30)
  expect(overspend({ actual: 115, budgeted: 100 })).toBeNull()
  expect(overspend({ actual: 50, budgeted: 0 })).toBeNull()
  expect(overspend(undefined)).toBeNull()
})
