import { describe, it, expect } from 'vitest'
import { makeDb, seedUser, signIn, addTx, apply, USER, OTHER } from './helpers.js'

async function fullUser(db, uid) {
  const u = await seedUser(db, uid)
  await addTx(db, uid, { date: '2026-06-10', amount: -20, expense: u.monthly, bank: u.bank })
  await addTx(db, uid, { date: '2026-06-12', amount: 1000, income: u.income, bank: u.bank })
  await db.query(`SELECT get_or_create_period($1, 'yearly', '2026-01-01')`, [uid])
  await apply(db, uid)
  await db.query(`INSERT INTO payee_rules (user_id, pattern, expense_item_id) VALUES ($1, 'CLUB', $2)`, [uid, u.monthly])
  await db.query(`INSERT INTO savings_goals (user_id, name, type) VALUES ($1, 'Trip', 'Short-Term')`, [uid])
  await db.query(`INSERT INTO recurring_due_days (user_id, pattern, due_day) VALUES ($1, 'CLUB', 5)`, [uid])
  await db.query(`INSERT INTO user_preferences (user_id) VALUES ($1)`, [uid])
  await db.query(`INSERT INTO global_pattern_votes (merchant_key, user_id, category_name) VALUES ('CLUB', $1, 'Subscriptions')`, [uid])
  return u
}

/** Rows this user owns, in every table that has a user_id column. */
async function owned(db, uid) {
  const { rows } = await db.query(`
    SELECT c.table_name AS t FROM information_schema.columns c
    JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE c.table_schema = 'public' AND c.column_name = 'user_id' AND t.table_type = 'BASE TABLE'`)
  const out = {}
  for (const { t } of rows) {
    out[t] = (await db.query(`SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`, [uid])).rows[0].n
  }
  return out
}
const del = (db, uid) => db.query(`SELECT delete_user_account($1)`, [uid])

describe('account deletion', () => {
  it('is refused by production as it stands', async () => {
    const db = await makeDb({ migrate: false })
    await fullUser(db, USER)
    await expect(del(db, USER)).rejects.toThrow(/foreign key/)
  })

  it('removes the login and every row the user owns, and nobody else’s', async () => {
    const db = await makeDb()
    await fullUser(db, OTHER)
    await fullUser(db, USER)
    const before = await owned(db, USER)
    expect(Object.values(before).every(n => n > 0), JSON.stringify(before)).toBe(true)
    const othersBefore = await owned(db, OTHER)

    await signIn(db, USER)
    await del(db, USER)

    expect(Object.values(await owned(db, USER)).every(n => n === 0)).toBe(true)
    expect((await db.query(`SELECT id FROM auth.users`)).rows).toEqual([{ id: OTHER }])
    expect(await owned(db, OTHER)).toEqual(othersBefore)
  })

  it('cannot be run for someone else, or signed out', async () => {
    const db = await makeDb()
    await fullUser(db, USER)
    await signIn(db, OTHER)
    await expect(del(db, USER)).rejects.toThrow(/Unauthorized/)
    await signIn(db, null)
    await expect(del(db, USER)).rejects.toThrow(/Unauthorized/)
  })
})

it('an income source with linked paychecks can be deleted', async () => {
  const db = await makeDb()
  const u = await fullUser(db, USER)
  await db.query(`DELETE FROM income_items WHERE id = $1`, [u.income])
  const { rows } = await db.query(`SELECT matched_income_id FROM transactions WHERE amount > 0`)
  expect(rows).toEqual([{ matched_income_id: null }])
})
