import { it, expect } from 'vitest'
import { makeDb, seedUser, addTx, apply, signIn, USER, OTHER } from './helpers.js'

it('the downloaded budget matches the screen, month by month, and is only yours', async () => {
  const db = await makeDb()
  const them = await seedUser(db, OTHER)
  await addTx(db, OTHER, { date: '2026-06-01', amount: -999, expense: them.monthly })
  await apply(db, OTHER)
  const me = await seedUser(db)
  await addTx(db, USER, { date: '2026-05-03', amount: -20, expense: me.monthly })
  await addTx(db, USER, { date: '2026-06-03', amount: -30, expense: me.monthly })
  await addTx(db, USER, { date: '2026-06-04', amount: 900, income: me.income, description: 'PAY' })
  await apply(db, USER)

  // Row level security as in production, where every table has it
  for (const t of ['period_items', 'budget_periods', 'transactions', 'expense_items', 'income_items', 'categories', 'bank_accounts', 'savings_goals']) {
    await db.exec(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY; GRANT SELECT ON ${t} TO authenticated;
      CREATE POLICY own ON ${t} USING (user_id = auth.uid());`)
  }
  await db.exec(`GRANT USAGE ON SCHEMA auth TO authenticated, anon; SET ROLE authenticated`)
  await signIn(db, USER)

  const budget = await db.query(`SELECT period_start::text AS p, label, actual::float AS a FROM export_budget WHERE actual <> 0 ORDER BY 1, 2`)
  expect(budget.rows).toEqual([
    { p: '2026-05-01', label: 'Subscriptions', a: 20 },
    { p: '2026-06-01', label: 'Paycheck', a: 900 }, { p: '2026-06-01', label: 'Subscriptions', a: 30 }])
  const tx = await db.query(`SELECT matched_budget_item AS item FROM export_transactions ORDER BY date`)
  expect(tx.rows.map(r => r.item)).toEqual(['Subscriptions', 'Subscriptions', 'Paycheck'])

  await db.exec(`SET ROLE anon`)
  for (const v of ['export_budget', 'export_transactions', 'export_goals', 'export_categories']) {
    await expect(db.query(`SELECT * FROM ${v}`)).rejects.toThrow(/permission denied/)
  }
})
