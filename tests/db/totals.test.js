import { describe, it, expect, beforeAll } from 'vitest'
import { makeDb, seedUser, signIn, addTx, apply, actuals, USER, OTHER } from './helpers.js'

const JUNE = '2026-06-10'
const reassign = (db, tx, item) => db.query(`SELECT reassign_transaction($1, $2, $3)`, [USER, tx, item])
const clearJune = db => db.query(`SELECT clear_month_import($1, '2026-06-01')`, [USER])
const promote = async (db, tx) => (await db.query(`SELECT promote_to_annual($1, $2) AS id`, [USER, tx])).rows[0].id

/** What every stored total should be, worked out from the transactions. */
async function fromTransactions(db) {
  const { rows } = await db.query(`
    SELECT k, sum(v)::float AS v FROM (
      SELECT CASE WHEN e.frequency = 'annual' THEN 'yearly ' || date_trunc('year', t.date)::date
                  ELSE 'monthly ' || date_trunc('month', t.date)::date END || ' ' || e.label AS k, -t.amount AS v
      FROM transactions t JOIN expense_items e ON e.id = t.matched_expense_id WHERE t.applied AND NOT t.ignored
      UNION ALL
      SELECT 'monthly ' || date_trunc('month', t.date)::date || ' ' || i.label, t.amount
      FROM transactions t JOIN income_items i ON i.id = t.matched_income_id WHERE t.applied AND NOT t.ignored
    ) x GROUP BY k HAVING sum(v) <> 0 ORDER BY k`)
  return Object.fromEntries(rows.map(r => [r.k, r.v]))
}

async function setup(migrate = true) {
  const db = await makeDb({ migrate })
  return { db, ...(await seedUser(db)) }
}

describe('faults in production as it stands', () => {
  it('moving a charge to a yearly item loses it', async () => {
    const { db, monthly, annual } = await setup(false)
    const tx = await addTx(db, USER, { date: JUNE, amount: -107, expense: monthly })
    await apply(db, USER)
    await reassign(db, tx, annual)
    expect(await actuals(db)).toEqual({})
  })
  it('re-importing a cleared month counts yearly charges twice', async () => {
    const { db, annual } = await setup(false)
    for (let i = 0; i < 2; i++) {
      await addTx(db, USER, { date: JUNE, amount: -107, expense: annual })
      await apply(db, USER)
      if (i === 0) await clearJune(db)
    }
    expect(await actuals(db)).toEqual({ 'yearly 2026-01-01 Club': 214 })
  })
})

describe('totals follow the transaction', () => {
  it('between monthly and yearly, and back', async () => {
    const { db, monthly, annual } = await setup()
    const tx = await addTx(db, USER, { date: JUNE, amount: -107, expense: monthly })
    await apply(db, USER)
    await reassign(db, tx, annual)
    expect(await actuals(db)).toEqual({ 'yearly 2026-01-01 Club': 107 })
    await reassign(db, tx, monthly)
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 Subscriptions': 107 })
  })

  it('to an item that has no row in that month', async () => {
    const { db, monthly } = await setup()
    const tx = await addTx(db, USER, { date: JUNE, amount: -50, expense: monthly })
    await apply(db, USER)
    const { rows } = await db.query(
      `INSERT INTO expense_items (user_id, label, frequency) VALUES ($1, 'New', 'monthly') RETURNING id`, [USER])
    await reassign(db, tx, rows[0].id)
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 New': 50 })
  })

  it('through undo and apply again', async () => {
    const { db, annual } = await setup()
    const tx = await addTx(db, USER, { date: JUNE, amount: -107, expense: annual })
    await apply(db, USER)
    await reassign(db, tx, null)
    expect(await actuals(db)).toEqual({})
    await db.query(`UPDATE transactions SET matched_expense_id = $1 WHERE id = $2`, [annual, tx]) // what the Undo button does
    await apply(db, USER)
    expect(await actuals(db)).toEqual({ 'yearly 2026-01-01 Club': 107 })
  })

  it('through clearing and re-importing a month, leaving other months alone', async () => {
    const { db, monthly, annual } = await setup()
    await addTx(db, USER, { date: '2026-05-31', amount: -9, expense: annual })
    await addTx(db, USER, { date: '2026-07-01', amount: -4, expense: monthly })
    for (let i = 0; i < 2; i++) {
      await addTx(db, USER, { date: '2026-06-30', amount: -107, expense: annual })
      await addTx(db, USER, { date: '2026-06-01', amount: -20, expense: monthly })
      await apply(db, USER)
      if (i === 0) await clearJune(db)
    }
    expect(await actuals(db)).toEqual({
      'monthly 2026-06-01 Subscriptions': 20, 'monthly 2026-07-01 Subscriptions': 4, 'yearly 2026-01-01 Club': 116 })
  })

  it('a refund filed under a category reduces it, and undoing puts it back', async () => {
    const { db, monthly } = await setup()
    await addTx(db, USER, { date: JUNE, amount: -100, expense: monthly })
    const refund = await addTx(db, USER, { date: '2026-06-20', amount: 30, expense: monthly })
    await apply(db, USER)
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 Subscriptions': 70 })
    await reassign(db, refund, null)
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 Subscriptions': 100 })
  })

  it('a deposit moved from income to a category stops counting as income', async () => {
    const { db, monthly, income } = await setup()
    const tx = await addTx(db, USER, { date: JUNE, amount: 30, income })
    await apply(db, USER)
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 Paycheck': 30 })
    await reassign(db, tx, monthly)
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 Subscriptions': -30 })
    await db.query(`SELECT reassign_income_transaction($1, $2, $3)`, [USER, tx, income])
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 Paycheck': 30 })
  })
})

describe('tracking a payee as yearly', () => {
  it("uses the charge's own month and cost, not today's month and the category budget", async () => {
    const { db, monthly } = await setup()
    const tx = await addTx(db, USER, { date: JUNE, amount: -139, expense: monthly, description: 'Shopping club' })
    await apply(db, USER)
    await db.query(`UPDATE period_items SET budgeted = 600`)
    const item = await promote(db, tx)
    expect(await actuals(db)).toEqual({ 'yearly 2026-01-01 Shopping club': 139 })
    const { rows } = await db.query(`SELECT budgeted::float AS b FROM period_items WHERE item_id = $1`, [item])
    expect(rows).toEqual([{ b: 139 }])
  })
  it('appears in a later year that is already open, and joins an existing item', async () => {
    const { db, monthly } = await setup()
    await db.query(`SELECT get_or_create_period($1, 'yearly', '2027-01-01')`, [USER])
    const a = await promote(db, await addTx(db, USER, { date: '2026-12-20', amount: -60, expense: monthly, description: 'Antivirus' }))
    const b = await promote(db, await addTx(db, USER, { date: '2026-12-21', amount: -5, expense: monthly, description: 'antivirus ' }))
    expect(b).toBe(a)
    const { rows } = await db.query(`
      SELECT bp.period_start::text AS y, budgeted::float AS b, actual::float AS a FROM period_items pi
      JOIN budget_periods bp ON bp.id = pi.period_id WHERE item_id = $1 ORDER BY 1`, [a])
    expect(rows).toEqual([{ y: '2026-01-01', b: 60, a: 65 }, { y: '2027-01-01', b: 60, a: 0 }])
  })
  it('folds back into the monthly category without losing anything', async () => {
    const { db, monthly } = await setup()
    const item = await promote(db, await addTx(db, USER, { date: JUNE, amount: -60, expense: monthly }))
    await db.query(`SELECT demote_annual_item($1, $2)`, [USER, item])
    expect(await actuals(db)).toEqual({ 'monthly 2026-06-01 Subscriptions': 60 })
  })
})

it('stored totals equal the transactions after 300 random edits', async () => {
  const { db, monthly, annual, income } = await setup()
  let seed = 7
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n
  const day = () => `2026-${String(1 + rnd(12)).padStart(2, '0')}-${String(1 + rnd(28)).padStart(2, '0')}`
  const pick = async () => { const { rows } = await db.query(`SELECT id FROM transactions ORDER BY id`); return rows[rnd(rows.length || 1)]?.id }
  await addTx(db, USER, { date: day(), amount: -5, expense: monthly })
  for (let i = 0; i < 300; i++) {
    const tx = await pick()
    switch (rnd(7)) {
      case 0: case 1: await addTx(db, USER, { date: day(), amount: -(1 + rnd(9000)) / 100, expense: rnd(2) ? monthly : annual, description: `P${rnd(4)}` }); break
      case 2: await addTx(db, USER, { date: day(), amount: 1 + rnd(500), ...(rnd(2) ? { income } : { expense: monthly }) }); break
      case 3: await apply(db, USER); break
      case 4: if (tx) await reassign(db, tx, [monthly, annual, null][rnd(3)]); break
      case 5: if (tx) await db.query(`SELECT reassign_income_transaction($1, $2, $3)`, [USER, tx, rnd(3) ? income : null]); break
      case 6: await db.query(`SELECT clear_month_import($1, $2)`, [USER, `2026-${String(1 + rnd(12)).padStart(2, '0')}-01`]); break
    }
  }
  await apply(db, USER)
  const expected = await fromTransactions(db)
  const stored = await actuals(db)
  expect(Object.keys(expected).length).toBeGreaterThan(5)
  expect(Object.keys(stored)).toEqual(Object.keys(expected))
  for (const k of Object.keys(expected)) expect(stored[k], k).toBeCloseTo(expected[k], 2)
})

describe('who may call what', () => {
  let db, tx, monthly
  beforeAll(async () => {
    ({ db, monthly } = await setup())
    tx = await addTx(db, USER, { date: JUNE, amount: -5, expense: monthly })
    await db.query(`INSERT INTO auth.users VALUES ($1)`, [OTHER])
  })
  it('every operation is refused for another user and when signed out', async () => {
    for (const who of [OTHER, null]) {
      await signIn(db, who)
      await expect(apply(db, USER)).rejects.toThrow(/Unauthorized/)
      await expect(reassign(db, tx, null)).rejects.toThrow(/Unauthorized/)
      await expect(clearJune(db)).rejects.toThrow(/Unauthorized/)
      await expect(promote(db, tx)).rejects.toThrow(/Unauthorized/)
    }
  })
  it("can't file your own charge under someone else's item", async () => {
    const theirs = await seedUserQuietly(db)
    await signIn(db, USER)
    await expect(reassign(db, tx, theirs)).rejects.toThrow(/not found/)
  })
  it('the internal helpers are not callable over the API', async () => {
    const { rows } = await db.query(`
      SELECT p.proname, has_function_privilege('authenticated', p.oid, 'execute') AS signed_in,
             has_function_privilege('anon', p.oid, 'execute') AS signed_out
      FROM pg_proc p WHERE p.proname IN ('add_to_actual', 'post_transaction', 'promote_to_annual') ORDER BY 1`)
    expect(rows).toEqual([
      { proname: 'add_to_actual',     signed_in: false, signed_out: false },
      { proname: 'post_transaction',  signed_in: false, signed_out: false },
      { proname: 'promote_to_annual', signed_in: true,  signed_out: false },
    ])
  })
})
async function seedUserQuietly(db) {
  const { rows } = await db.query(
    `INSERT INTO expense_items (user_id, label, frequency) VALUES ($1, 'Theirs', 'monthly') RETURNING id`, [OTHER])
  return rows[0].id
}
