import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const here = import.meta.dirname
const MIGRATIONS = join(here, '../../supabase/migrations')

/**
 * A throwaway Postgres holding production's structure and no data.
 * `migrate: false` stops before supabase/migrations, to show the fault a
 * migration fixes. `upTo` runs migrations up to and including that filename.
 */
export async function makeDb({ migrate = true } = {}) {
  const db = new PGlite()
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('app.uid', true), '')::uuid $$;
  `)
  await db.exec(readFileSync(join(here, 'live-baseline.sql'), 'utf8'))
  if (migrate) {
    for (const f of readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'))
    }
  }
  return db
}

export const USER = '11111111-1111-1111-1111-111111111111'
export const OTHER = '22222222-2222-2222-2222-222222222222'

export const signIn = (db, uid) => db.query(`SELECT set_config('app.uid', $1, false)`, [uid ?? ''])

/** A signed-in user with one monthly category and one yearly item. */
export async function seedUser(db, uid = USER) {
  await db.query(`INSERT INTO auth.users VALUES ($1)`, [uid])
  await signIn(db, uid)
  const one = async (sql, args) => (await db.query(sql, args)).rows[0].id
  const cat     = await one(`INSERT INTO categories (user_id, name) VALUES ($1, 'Subscriptions') RETURNING id`, [uid])
  const monthly = await one(`INSERT INTO expense_items (user_id, label, category_id, frequency, budgeted) VALUES ($1, 'Subscriptions', $2, 'monthly', 100) RETURNING id`, [uid, cat])
  const annual  = await one(`INSERT INTO expense_items (user_id, label, category_id, frequency, budgeted) VALUES ($1, 'Club', $2, 'annual', 240) RETURNING id`, [uid, cat])
  const income  = await one(`INSERT INTO income_items (user_id, label, budgeted) VALUES ($1, 'Paycheck', 1000) RETURNING id`, [uid])
  const bank    = await one(`INSERT INTO bank_accounts (user_id, name) VALUES ($1, 'Checking') RETURNING id`, [uid])
  return { uid, cat, monthly, annual, income, bank }
}

export async function addTx(db, uid, { date, amount, expense = null, income = null, description = 'CLUB', bank = null }) {
  const { rows } = await db.query(
    `INSERT INTO transactions (user_id, date, description, amount, matched_expense_id, matched_income_id, bank_account_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [uid, date, description, amount, expense, income, bank])
  return rows[0].id
}

export const apply = (db, uid) => db.query(`SELECT apply_transactions_to_budget($1)`, [uid])

/** Every non-zero stored total, as { 'monthly 2026-06-01 Subscriptions': 107 } */
export async function actuals(db) {
  const { rows } = await db.query(`
    SELECT bp.period_type || ' ' || bp.period_start || ' ' || coalesce(e.label, i.label) AS k, pi.actual::float AS v
    FROM period_items pi
    JOIN budget_periods bp ON bp.id = pi.period_id
    LEFT JOIN expense_items e ON e.id = pi.item_id
    LEFT JOIN income_items  i ON i.id = pi.item_id
    WHERE pi.actual <> 0 ORDER BY 1`)
  return Object.fromEntries(rows.map(r => [r.k, r.v]))
}
