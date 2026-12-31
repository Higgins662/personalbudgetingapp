import { describe, it, expect } from 'vitest'
import { makeDb, signIn, actuals, USER, OTHER } from './helpers.js'
import { buildPlan } from '../../src/lib/setupPlan'
import { DEFAULT_CATEGORIES } from '../../src/lib/seedData'

const categories = [...DEFAULT_CATEGORIES.map((c, i) => ({ ...c, id: `c${i}` })), { id: 'mine', name: 'Beekeeping', color: '#123456' }]
const id = name => categories.find(c => c.name === name).id
const tx = (date, description, amount) => ({ date, description, amount })

const plan = buildPlan({
  month: '2026-06-01', categories,
  accounts: [
    { name: 'Card', colMap: { dateCol: 'Transaction Date', descCol: 'Description', amountCol: 'Debit', creditCol: 'Credit', amountSign: 'split' },
      transactions: [tx('2026-05-20', 'GROCER', -100), tx('2026-06-05', 'GROCER', -45), tx('2026-06-07', 'GROCER', 10), tx('2026-06-08', 'HIVE SHOP', -60), tx('2026-06-09', 'CLUB', -240)] },
    { name: 'Checking', colMap: { dateCol: 'Date', descCol: 'Memo', amountCol: 'Amount', creditCol: '', amountSign: 'negative' },
      transactions: [tx('2026-06-01', 'ACME CORP PAYROLL 1001', 2000), tx('2026-06-15', 'ACME CORP PAYROLL 1002', 2000), tx('2026-06-20', 'CARD CO AUTOPAY', -145), tx('2026-06-21', 'MYSTERY', -5)] },
  ],
  assignments: { GROCER: id('Food & Groceries'), 'HIVE SHOP': 'mine', CLUB: id('Subscriptions/Memberships'), 'CARD CO AUTOPAY': id('Transfers & Payments') },
  yearlyKeys: new Set(['CLUB']),
  incomeSelections: { 'ACME CORP PAYROLL': { checked: true } },
})

async function start({ migrate = true } = {}) {
  const db = await makeDb({ migrate })
  await db.query(`INSERT INTO auth.users VALUES ($1), ($2)`, [USER, OTHER])
  await signIn(db, USER)
  return db
}
const create = (db, p = plan, uid = USER) => db.query(`SELECT create_budget($1, $2)`, [uid, JSON.stringify(p)])
const count = async (db, table) => (await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE user_id = $1`, [USER])).rows[0].n
const TABLES = ['categories', 'bank_accounts', 'income_items', 'expense_items', 'transactions', 'payee_rules', 'savings_goals', 'budget_periods', 'period_items']

describe('saving a first budget', () => {
  it('puts every transaction in its own month, or year, once', async () => {
    const db = await start()
    await create(db)
    expect(await actuals(db)).toEqual({
      'monthly 2026-05-01 Food & Groceries': 100,
      'monthly 2026-06-01 Food & Groceries': 35, // 45 less a 10 refund
      'monthly 2026-06-01 Beekeeping': 60,
      'monthly 2026-06-01 Direct Deposit Checking': 4000,
      'yearly 2026-01-01 CLUB': 240,
    })
    const { rows } = await db.query(`SELECT description, ignored, applied FROM transactions WHERE NOT applied ORDER BY date`)
    expect(rows).toEqual([{ description: 'CARD CO AUTOPAY', ignored: true, applied: false }, { description: 'MYSTERY', ignored: false, applied: false }])
  })
  it('gives every category a line, and remembers each account’s columns and payees', async () => {
    const db = await start()
    await create(db)
    const missing = await db.query(`SELECT c.name FROM categories c WHERE NOT EXISTS (
      SELECT 1 FROM expense_items e WHERE e.category_id = c.id AND e.frequency = 'monthly')`)
    expect(missing.rows).toEqual([])
    const banks = await db.query(`SELECT name, col_amount, col_credit, amount_sign FROM bank_accounts ORDER BY name`)
    expect(banks.rows).toEqual([
      { name: 'Card', col_amount: 'Debit', col_credit: 'Credit', amount_sign: 'split' },
      { name: 'Checking', col_amount: 'Amount', col_credit: null, amount_sign: 'negative' }])
    const rules = await db.query(`SELECT r.pattern, e.label, e.frequency FROM payee_rules r JOIN expense_items e ON e.id = r.expense_item_id ORDER BY 1`)
    expect(rules.rows.map(Object.values)).toEqual([
      ['CARD CO AUTOPAY', 'Transfers & Payments', 'monthly'], ['CLUB', 'CLUB', 'annual'],
      ['GROCER', 'Food & Groceries', 'monthly'], ['HIVE SHOP', 'Beekeeping', 'monthly']])
  })
  it('saves the budgets that were shown', async () => {
    const db = await start()
    await create(db)
    const { rows } = await db.query(`SELECT coalesce(e.label, i.label) AS k, pi.budgeted::float AS v FROM period_items pi
      JOIN budget_periods bp ON bp.id = pi.period_id AND bp.period_type = 'monthly' AND bp.period_start = '2026-06-01'
      LEFT JOIN expense_items e ON e.id = pi.item_id LEFT JOIN income_items i ON i.id = pi.item_id WHERE pi.budgeted <> 0 ORDER BY 1`)
    expect(Object.fromEntries(rows.map(r => [r.k, r.v]))).toEqual({ Beekeeping: 60, 'Direct Deposit Checking': 4000, 'Food & Groceries': 135 })
  })
  it('leaves nothing behind when it fails, and works on the next try', async () => {
    const db = await start()
    const broken = { ...plan, transactions: [...plan.transactions, { ...plan.transactions[0], date: 'not a date' }] }
    await expect(create(db, broken)).rejects.toThrow()
    for (const t of TABLES) expect([t, await count(db, t)]).toEqual([t, 0])
    await create(db)
    expect(await count(db, 'transactions')).toBe(9)
  })
  it('refuses to add a second budget on top, or one for someone else', async () => {
    const db = await start()
    await create(db)
    await expect(create(db)).rejects.toThrow(/already set up/)
    expect(await count(db, 'bank_accounts')).toBe(2)
    await expect(create(db, plan, OTHER)).rejects.toThrow(/Unauthorized/)
  })
  it('works without any statements', async () => {
    const db = await start()
    await create(db, buildPlan({ month: '2026-06-01' }))
    expect(await count(db, 'expense_items')).toBe(DEFAULT_CATEGORIES.length)
    expect(await count(db, 'income_items')).toBe(2)
    expect(await actuals(db)).toEqual({})
  })
  it('production as it stands refuses a statement with two amount columns', async () => {
    const db = await start({ migrate: false })
    await expect(db.query(`INSERT INTO bank_accounts (user_id, name, amount_sign) VALUES ($1, 'Card', 'split')`, [USER])).rejects.toThrow(/amount_sign_check/)
  })
})
