import { it, expect, vi } from 'vitest'

const holder = vi.hoisted(() => ({ client: null }))
vi.mock('../../src/lib/supabase', () => ({ get supabase() { return holder.client } }))

import { makeDb, signIn, USER } from './helpers.js'
import { makeClient } from './client.js'
import { buildPlan } from '../../src/lib/setupPlan'
import { createBudget } from '../../src/lib/seed'

it('setup ties each income line to its bank, and its actual is that bank’s total for the month', async () => {
  const db = await makeDb()
  await db.query(`INSERT INTO auth.users VALUES ($1)`, [USER])
  await signIn(db, USER)
  holder.client = makeClient(db)
  const colMap = { dateCol: 'Date', descCol: 'Description', amountCol: 'Amount', creditCol: '', amountSign: 'negative' }
  const pay = (date, amount) => ({ date, description: 'ACME PAYROLL', amount })
  const { error } = await createBudget(USER, buildPlan({
    month: '2026-06-01',
    accounts: [
      { name: 'First', colMap, transactions: [pay('2026-06-05', 1000), pay('2026-06-19', 1000)] },
      { name: 'Second', colMap, transactions: [pay('2026-06-05', 300)] },
    ],
    incomeSelections: { 'ACME PAYROLL': { checked: true } },
  }))
  expect(error).toBeNull()
  const { rows } = await db.query(`SELECT i.label, b.name AS bank, pi.actual::float AS actual FROM income_items i
    LEFT JOIN bank_accounts b ON b.id = i.bank_account_id
    JOIN period_items pi ON pi.item_id = i.id JOIN budget_periods bp ON bp.id = pi.period_id AND bp.period_type = 'monthly'
    ORDER BY i.label`)
  expect(rows).toEqual([
    { label: 'Direct Deposit First', bank: 'First', actual: 2000 },
    { label: 'Direct Deposit Second', bank: 'Second', actual: 300 }])
})
