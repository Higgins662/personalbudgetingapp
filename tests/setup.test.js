import { describe, it, expect } from 'vitest'
import { monthsCovered, suggestBudget, buildPlan } from '../src/lib/setupPlan'
import { groupByPayee, tagLikelyIncome } from '../src/lib/transactionAnalysis'
import { matchIncome, incomeLinesFor } from '../src/lib/incomeMatch'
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
    const s = suggestBudget({ accounts, categories, assignments: { LANDLORD: 'rent', GROCER: 'food' }, incomeSelections: { 'ACME PAYROLL': { checked: true } } })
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
  it('add up on one line for their bank', () => {
    const plan = buildPlan({ month: '2026-01-01', accounts, categories, incomeSelections: { [group.key]: { checked: true } } })
    expect(plan.income).toEqual([{ label: 'Direct Deposit Checking', account: 0, budgeted: 2167 }]) // every two weeks
    expect(plan.transactions.map(t => t.income)).toEqual([0, 0, 0])
  })
  it('a card recording its own payment is left out, not left over', () => {
    const plan = buildPlan({ month: '2026-01-01', categories, accounts: [account('Card', ['2026-01-05', 'AUTOPAY PAYMENT - THANK YOU', 500], ['2026-01-06', 'MOBILE DEPOSIT', 50])] })
    expect(plan.transactions.map(t => t.ignored)).toEqual([true, false])
  })
  it('two employers paying into one bank make one line, and each bank has its own', () => {
    const banks = [account('Checking', ...pay, ['2026-01-09', 'OTHER CO PAYROLL', 500]), account('Savings', ['2026-01-09', 'OTHER CO PAYROLL', 200])]
    const incomeSelections = Object.fromEntries(groupByPayee(banks.flatMap(b => b.transactions), 'credit').map(g => [g.key, { checked: true }]))
    const plan = buildPlan({ month: '2026-01-01', accounts: banks, categories, incomeSelections })
    expect(plan.income).toEqual([
      { label: 'Direct Deposit Checking', account: 0, budgeted: 2667 }, { label: 'Direct Deposit Savings', account: 1, budgeted: 200 }])
    expect(plan.transactions.map(t => t.income)).toEqual([0, 0, 0, 0, 1])
  })
  it('a shop’s refunds are not guessed to be income', () => {
    const tx = account('Card', ['2026-01-02', 'SHOE SHOP', -900], ['2026-01-03', 'SHOE SHOP', 600]).transactions
    expect(tagLikelyIncome(groupByPayee(tx, 'credit'), tx)[0].likelyIncome).toBe(false)
  })
})

describe('importing a statement', () => {
  const income = [{ id: 'truist', label: 'Direct Deposit A', bank_account_id: 'A' }, { id: 'wells', label: 'Direct Deposit B', bank_account_id: 'B' }]
  const rows   = [['ACME CORP PAYROLL 100004', 1000], ['SIDE GIG DIRECT DEP', 200], ['MOBILE DEPOSIT', 50], ['GROCER', -5]].map(([description, amount]) => ({ description, amount }))
  const lineOf = (...args) => matchIncome(rows, ...args).map(t => t.matched_income_id)

  it('adds all of a bank’s pay to that bank’s line', () => {
    expect(lineOf(income, [], 'A')).toEqual(['truist', 'truist', undefined, undefined])
    expect(lineOf(income, [], 'B')).toEqual(['wells', 'wells', undefined, undefined])
  })
  it('follows the bank even if the same employer used to pay into another', () => {
    expect(lineOf(income, [{ description: 'ACME CORP PAYROLL 100003', amount: 1000, matched_income_id: 'truist' }], 'B')[0]).toBe('wells')
  })
  it('counts a kind of deposit that was counted before, whatever it’s called', () => {
    expect(lineOf(income, [{ description: 'MOBILE DEPOSIT', amount: 70, matched_income_id: 'truist' }], 'A')[2]).toBe('truist')
  })
  it('never adds a new bank’s pay to another bank’s line', () => {
    expect(lineOf(income, [], null)).toEqual([undefined, undefined, undefined, undefined])
    expect(lineOf([...income, { id: 'new', label: 'Direct Deposit C' }], [], null)).toEqual(['new', 'new', undefined, undefined])
  })
  it('offers only the bank’s own line, plus wherever the row already is', () => {
    expect(incomeLinesFor(income, 'A').map(i => i.id)).toEqual(['truist'])
    expect(incomeLinesFor(income, 'A', 'wells').map(i => i.id)).toEqual(['truist', 'wells'])
  })
})

it('overspend warnings use last month as it stands now', () => {
  expect(overspend({ actual: 130, budgeted: 100 })).toBe(30)
  expect(overspend({ actual: 115, budgeted: 100 })).toBeNull()
  expect(overspend({ actual: 50, budgeted: 0 })).toBeNull()
  expect(overspend(undefined)).toBeNull()
})
