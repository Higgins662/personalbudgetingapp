import { it, expect } from 'vitest'
import { makeDb, signIn, seedUser, USER } from './helpers.js'
import { makeClient } from './client.js'
import { fetchAll } from '../../src/lib/fetchAll'
import { withoutDuplicates } from '../../src/lib/csvParser'

it('sees every saved row, so re-importing a big statement adds nothing', async () => {
  const db = await makeDb()
  await seedUser(db)
  await signIn(db, USER)
  const { rows: [{ id: bank }] } = await db.query(
    `INSERT INTO bank_accounts (user_id, name) VALUES ($1, 'Card') RETURNING id`, [USER])
  await db.query(`INSERT INTO transactions (user_id, bank_account_id, date, description, amount)
    SELECT $1, $2, date '2026-01-01' + (n % 300), 'SHOP ' || n, -n FROM generate_series(1, 2300) n`, [USER, bank])
  const client = makeClient(db)

  const capped = await client.from('transactions').select('*').eq('user_id', USER)
  expect(capped.data).toHaveLength(1000) // what the app used to work from

  const { data } = await fetchAll(() => client.from('transactions').select('*').eq('user_id', USER)
    .order('date', { ascending: false }).order('id'))
  expect(new Set(data.map(r => r.id)).size).toBe(2300)
  expect(withoutDuplicates(data.map(({ id, ...r }) => r), data).fresh).toHaveLength(0)
})

it('passes an error on instead of looking like an empty result', async () => {
  const client = makeClient(await makeDb())
  expect((await fetchAll(() => client.from('no_such_table').select('*'))).error).toBeTruthy()
})
