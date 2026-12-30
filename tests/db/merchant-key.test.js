import { describe, it, expect, beforeAll } from 'vitest'
import { makeDb } from './helpers.js'
import { merchantKey, isPersonalPayment, shareableMerchant } from '../../src/lib/merchantKey'

// All invented.
const EXAMPLES = [
  'POS DEBIT 0142 CORNER CAFE SPRINGFIELD IL', 'SQ *CORNER CAFE 555-010-0100 IL', 'TST* NOODLE BAR 00123', 'AMZN MKTP US*AB12CD34E',
  'PAYPAL *STREAMCO 4029357733 CA', 'RECURRING PAYMENT AUTHORIZED ON 05/22 GYM CLUB XXXXXXXX1234', 'SHOP#1234 TULSA OK', '05-22 GROCER 12 TX',
  'SP ACME 05-22 SHOPACME.COM NY 0000 DEBIT CARD RECURRING PYMT', 'CHECKCARD 0522 BOOK STORE 24000 PORTLAND OR', 'ZELLE TO SAM DOE', 'ATM WITHDRAWAL 12',
  'CHECK 1024', 'CHECKERS DRIVE IN', 'ACME PAYROLL 1001 SAM DOE', '', '1234', 'A B C', '  spaced   out  shop  ', 'GAS*N*GO 12', 'ONLINE PMT WATER CO REF 99', 'BIG-BOX 2026-05-22',
]
const WORDS = 'SQ *CAFE TST* POS DEBIT CARD ACH ONLINE PYMT PAYMENT ON 0142 12/05 05/22/2026 05-22 555-0100 XXXX1234 #12 IL CA GROCER NOODLE BAR123 AMZN US*AB1 A CO. SHOP.COM PURCHASE RECURRING O\'BRIEN 7-ELEVEN'.split(' ')
let seed = 7
const next = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
const RANDOM = Array.from({ length: 2000 }, () => Array.from({ length: 1 + next(7) }, () => WORDS[next(WORDS.length)]).join(' '))

describe('what is sent about a merchant', () => {
  let sql
  beforeAll(async () => {
    const db = await makeDb({ migrate: false })
    sql = async list => (await db.query(
      `SELECT merchant_key(d) AS key, is_personal_payment(d) AS personal FROM unnest($1::text[]) WITH ORDINALITY x(d, n) ORDER BY n`, [list])).rows
  })

  it('is what the database would have cut it down to anyway', async () => {
    const all = [...EXAMPLES, ...RANDOM]
    const theirs = await sql(all)
    expect(all.map(merchantKey)).toEqual(theirs.map(r => r.key))
    expect(all.map(isPersonalPayment)).toEqual(theirs.map(r => r.personal))
  })
  it('still names the same shop after the database cuts it down again', async () => {
    const keys = EXAMPLES.map(shareableMerchant).filter(Boolean)
    const again = (await sql(keys)).map(r => r.key)
    expect(keys.filter((k, i) => k !== again[i])).toEqual(['GAS*N']) // loses its second star
  })
  it('holds no numbers, card digits or people paid', () => {
    expect(EXAMPLES.map(shareableMerchant).filter(k => /\d|SPRINGFIELD|SAM|XXXX/.test(k ?? ''))).toEqual(['CORNER CAFE SPRINGFIELD'])
    expect(shareableMerchant('ZELLE TO SAM DOE')).toBeNull()
    expect(shareableMerchant('ACME PAYROLL 1001 SAM DOE')).toBeNull()
  })
})
