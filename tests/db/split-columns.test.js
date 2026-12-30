import { describe, it, expect, vi } from 'vitest'
import { makeDb, signIn, USER } from './helpers.js'
import { makeClient } from './client.js'

const client = vi.hoisted(() => ({ current: null }))
vi.mock('../../src/lib/supabase', () => ({
  supabase: { from: (...a) => client.current.from(...a), rpc: (...a) => client.current.rpc(...a) },
}))
const { seedCategories, seedFromTransactions } = await import('../../src/lib/seed')
const { parseCSV, getCSVHeaders, guessColMap, extractTransactions } = await import('../../src/lib/csvParser')

const CSV = [
  'Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit',
  '2026-06-05,2026-06-06,1234,GROCER,Food,45.00,',
  '2026-06-07,2026-06-08,1234,GROCER,Food,,10.00',
].join('\n')

async function setUp(db) {
  await db.query(`INSERT INTO auth.users VALUES ($1)`, [USER])
  await signIn(db, USER)
  client.current = makeClient(db)
  const { catMap } = await seedCategories(USER)
  const colMap = guessColMap(getCSVHeaders(CSV))
  const transactions = extractTransactions(parseCSV(CSV), colMap, null)
    .map(t => ({ ...t, stagingBankId: 'bank-0', assignedCategoryId: t.amount < 0 ? catMap['Food & Groceries'] : null }))
  return seedFromTransactions(USER, {
    incomeRows:  [{ label: 'Income', budgeted: 0, actual: 0 }],
    expenseRows: [{ label: 'Food & Groceries', category_id: catMap['Food & Groceries'], budgeted: 50, actual: 0, frequency: 'monthly' }],
    bankAccounts: [{ name: 'Card', colMap, stagingId: 'bank-0' }],
    transactions, payeeRuleMap: {},
  })
}

describe('setup with separate debit and credit columns', () => {
  it('is refused by production as it stands', async () => {
    const { error } = await setUp(await makeDb({ migrate: false }))
    expect(error.message).toMatch(/amount_sign_check/)
  })
  it('saves, and remembers both columns for next month', async () => {
    const db = await makeDb()
    expect((await setUp(db)).error).toBeNull()
    const { rows } = await db.query(`SELECT col_date, col_amount, col_credit, amount_sign FROM bank_accounts`)
    expect(rows).toEqual([{ col_date: 'Transaction Date', col_amount: 'Debit', col_credit: 'Credit', amount_sign: 'split' }])
    const tx = await db.query(`SELECT amount::float AS a FROM transactions ORDER BY date`)
    expect(tx.rows.map(r => r.a)).toEqual([-45, 10])
  })
})
