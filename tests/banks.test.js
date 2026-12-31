import { describe, it, expect } from 'vitest'
import { readdirSync } from 'node:fs'
import { BANKS, POPULAR, KINDS, banksOfKind, searchBanks, bankForAccount, stepsFor, GENERIC_STEPS } from '../src/lib/banks'
import { downloadDates, dateSpan, shortDate, addDays, daysBetween } from '../src/lib/downloadDates'
import { openStatement } from '../src/lib/statementFile'
import { extractTransactions } from '../src/lib/csvParser'

const first = q => searchBanks(q)[0]?.name

describe('the bank list', () => {
  it('has no repeats', () => {
    for (const key of ['id', 'name', 'url', 'as']) {
      const all = BANKS.map(b => b[key])
      expect(all.filter((v, i) => all.indexOf(v) !== i), key).toEqual([])
    }
  })
  it('only links to plain https addresses with nothing about the user in them', () => {
    for (const b of BANKS) {
      const url = new URL(b.url)
      expect(url.protocol).toBe('https:')
      expect(url.hostname).toBe(b.site)
      expect(b.site).toMatch(/^([a-z0-9-]+\.)+[a-z]{2,}$/)
      expect(url.search + url.hash + url.username + url.port).toBe('')
    }
  })
  it('has an icon file for every bank that says it has one, and no spares', () => {
    const files = readdirSync(new URL('../public/banks', import.meta.url)).sort()
    expect(files).toEqual(BANKS.filter(b => b.icon).map(b => `${b.id}.png`).sort())
    for (const b of POPULAR) expect(b.icon, b.name).toBeTruthy()
  })
  it('puts every institution under a heading', () => {
    expect(KINDS.reduce((n, k) => n + banksOfKind(k.id).length, 0)).toBe(BANKS.length)
    expect(POPULAR.map(b => b.name).slice(0, 3)).toEqual(['Chase', 'Bank of America', 'Wells Fargo'])
  })
  it('mentions the dates in every set of steps but Cash App’s, which has no choice of dates', () => {
    const without = BANKS.filter(b => b.steps && !b.steps.some(s => s.includes('{dates}'))).map(b => b.name)
    expect(without).toEqual(['Cash App'])
    for (const b of [null, ...BANKS]) {
      for (const s of stepsFor(b, 'Dec 1 to Dec 30')) {
        expect(s).not.toContain('{')
        expect(s.split('**').length % 2, s).toBe(1) // every label is closed
      }
    }
    expect(stepsFor(null, 'x')).toHaveLength(GENERIC_STEPS.length)
  })
})

describe('searching', () => {
  it('finds banks the way people type them', () => {
    expect(first('chase')).toBe('Chase')
    expect(first('BofA')).toBe('Bank of America')
    expect(first('amex')).toBe('American Express')
    expect(first('us bank')).toBe('U.S. Bank')
    expect(first('bb&t')).toBe('Truist')
    expect(first('m&t')).toBe('M&T Bank')
    expect(first('e*trade')).toBe('E*TRADE')
    expect(first('keybank')).toBe('KeyBank')
    expect(first('citynational')).toBe('City National Bank (California)')
    expect(first('  Navy ')).toBe('Navy Federal')
  })
  it('finds a card by its own name', () => {
    expect(first('sapphire')).toBe('Chase')
    expect(first('lowe’s')).toBe('Synchrony (store cards)')
    expect(first("lowe's")).toBe('Synchrony (store cards)')
  })
  it('puts well-known names first, and offers Capital One for Discover', () => {
    expect(searchBanks('ch').slice(0, 2).map(b => b.name)).toEqual(['Chase', 'Charles Schwab'])
    expect(searchBanks('discover').map(b => b.name)).toEqual(['Discover', 'Capital One'])
  })
  it('finds nothing for nonsense or blanks', () => {
    expect(searchBanks('zzqx')).toEqual([])
    expect(searchBanks('  ')).toEqual([])
  })
})

describe('recognising an account from its name', () => {
  const of = n => bankForAccount(n)?.name ?? null
  it('works for the names people give their accounts', () => {
    expect(of('Truist')).toBe('Truist')
    expect(of('Wells Fargo')).toBe('Wells Fargo')
    expect(of('Chase Checking')).toBe('Chase')
    expect(of('joint BofA savings')).toBe('Bank of America')
    expect(of('First Citizens')).toBe('First Citizens Bank')
  })
  it('recognises every account it names itself', () => {
    expect(BANKS.filter(b => bankForAccount(b.as) !== b).map(b => b.name)).toEqual([])
  })
  it('would rather have no link than the wrong bank’s', () => {
    expect(of('Citizens National Bank')).toBe(null)
    expect(of('Regions Community Credit Union')).toBe(null)
    expect(of('Fidelity Bank')).toBe(null)
    expect(of('Columbia Bank')).toBe(null) // two unrelated banks share this name
    expect(of('Checking')).toBe(null)
    expect(of('')).toBe(null)
    expect(of(undefined)).toBe(null)
  })
})

describe('which dates to download', () => {
  const rows = [
    { bank_account_id: 'a', date: '2026-12-11' }, { bank_account_id: 'a', date: '2026-12-22' },
    { bank_account_id: 'a', date: '2026-11-02' }, { bank_account_id: 'b', date: '2026-12-29' },
  ]
  it('starts a week before the last saved transaction for that account', () => {
    expect(downloadDates(rows, 'a', '2026-12-30')).toEqual({ last: '2026-12-22', from: '2026-12-15', to: '2026-12-30', stale: true })
    expect(downloadDates(rows, 'b', '2026-12-30')).toMatchObject({ last: '2026-12-29', from: '2026-12-22', stale: false })
  })
  it('takes the last three full months the first time', () => {
    expect(downloadDates(rows, 'new', '2026-12-30')).toEqual({ last: null, from: '2026-09-01', to: '2026-12-30', stale: true })
    expect(downloadDates([], null, '2027-01-05').from).toBe('2026-10-01')
  })
  it('isn’t thrown by a transaction dated in the future', () => {
    expect(downloadDates([...rows, { bank_account_id: 'a', date: '2027-06-01' }], 'a', '2026-12-30').last).toBe('2026-12-22')
  })
  it('counts days across months, years and clock changes', () => {
    expect(addDays('2027-01-03', -7)).toBe('2026-12-27')
    expect(addDays('2026-03-10', -7)).toBe('2026-03-03')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(daysBetween('2026-10-30', '2026-11-02')).toBe(3)
  })
  it('writes them plainly', () => {
    expect(dateSpan({ from: '2026-12-15', to: '2026-12-30' })).toBe('Dec 15 – Dec 30')
    expect(dateSpan({ from: '2026-12-27', to: '2027-01-03' })).toBe('Dec 27, 2026 – Jan 3')
    expect(shortDate('2026-02-01', '2026-12-30')).toBe('Feb 1')
  })
})

describe('opening what the bank gave them', () => {
  const file = (text, name = 'export.csv') => new File([text], name)
  const amounts = async text => {
    const { statement } = await openStatement(file(text))
    return extractTransactions(statement.rows, statement.colMap, 'x').map(t => t.amount)
  }

  it('says what to do about a PDF or an Excel workbook', async () => {
    expect((await openStatement(file('%PDF-1.7 …', 'dec.pdf'))).error).toMatch(/PDF/)
    expect((await openStatement(file('PK\u0003\u0004…', 'dec.xlsx'))).error).toMatch(/Excel/)
    expect((await openStatement(new File([new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1])], 'dec.xls'))).error).toMatch(/Excel/)
    expect((await openStatement(file(''))).error).toMatch(/no transactions/)
  })

  // Layouts these companies are known to use; the people and amounts are made up.
  it('reads American Express, where purchases are positive', async () => {
    expect(await amounts([
      'Date,Description,Amount',
      '12/03/2026,CORNER GROCERY,54.20', '12/05/2026,GAS STATION 12,38.00', '12/08/2026,BOOK SHOP,17.45',
      '12/10/2026,AUTOPAY PAYMENT - THANK YOU,-400.00', '12/12/2026,CITY PHARMACY,9.99',
    ].join('\n'))).toEqual([-54.2, -38, -17.45, 400, -9.99])
  })
  it('reads Apple Card', async () => {
    expect(await amounts([
      'Transaction Date,Clearing Date,Description,Merchant,Category,Type,Amount (USD),Purchased By',
      '12/03/2026,12/04/2026,"CORNER GROCERY 1 MAIN ST",Corner Grocery,Grocery,Purchase,54.20,Sam Example',
      '12/05/2026,12/06/2026,"GAS STATION 12",Gas Station,Gas,Purchase,38.00,Sam Example',
      '12/07/2026,12/07/2026,"ACH DEPOSIT INTERNET TRANSFER",Ach Deposit,Payment,Payment,-250.00,Sam Example',
      '12/09/2026,12/10/2026,"BOOK SHOP",Book Shop,Shopping,Purchase,17.45,Sam Example',
    ].join('\n'))).toEqual([-54.2, -38, 250, -17.45])
  })
  it('goes by the word “Sale” on a Chase card, even when refunds outnumber purchases', async () => {
    expect(await amounts([
      'Transaction Date,Post Date,Description,Category,Type,Amount,Memo',
      '12/03/2026,12/04/2026,CORNER GROCERY,Groceries,Sale,-54.20,', '12/05/2026,12/06/2026,SHOE SHOP,Shopping,Return,80.00,',
      '12/06/2026,12/07/2026,SHOE SHOP,Shopping,Return,35.00,', '12/07/2026,12/08/2026,COAT SHOP,Shopping,Return,60.00,',
      '12/08/2026,12/08/2026,BOOK SHOP,Shopping,Return,12.00,',
    ].join('\n'))).toEqual([-54.2, 80, 35, 60, 12])
  })
  it('reads Venmo, which has a title above the headings and spaces in its amounts', async () => {
    expect(await amounts([
      'Account Statement - (@sam-example),,,,,,,,,', 'Account Activity,,,,,,,,,',
      ',ID,Datetime,Type,Status,Note,From,To,Amount (total),Destination',
      ',,,,,,,,,',
      ',1001,2026-12-03T18:22:10,Payment,Complete,Pizza,Sam Example,Pat Sample,- $15.00,',
      ',1002,2026-12-05T09:10:00,Payment,Complete,Rent share,Lee Sample,Sam Example,+ $200.00,',
      ',1003,2026-12-09T12:00:00,Payment,Complete,Tickets,Sam Example,Pat Sample,- $42.50,',
    ].join('\n'))).toEqual([-15, 200, -42.5])
  })
  it('reads PayPal, counting what’s left after the fee', async () => {
    expect(await amounts([
      '"Date","Time","TimeZone","Name","Type","Status","Currency","Gross","Fee","Net","From Email Address","Balance"',
      '"12/03/2026","10:00:00","EST","Craft Shop","Express Checkout Payment","Completed","USD","-23.10","0.00","-23.10","sam@example.com","100.00"',
      '"12/06/2026","11:00:00","EST","Pat Sample","General Payment","Completed","USD","60.00","-1.80","58.20","pat@example.com","158.20"',
      '"12/08/2026","12:00:00","EST","Music App","Subscription Payment","Completed","USD","-10.99","0.00","-10.99","sam@example.com","147.21"',
    ].join('\n'))).toEqual([-23.1, 58.2, -10.99])
  })
  it('reads Cash App', async () => {
    expect(await amounts([
      '"Transaction ID","Date","Transaction Type","Currency","Amount","Fee","Net Amount","Asset Type","Asset Price","Asset Amount","Status","Notes","Name of sender/receiver","Account"',
      '"t1","2026-12-03 10:00:00 EST","P2P","USD","-$25.00","$0","-$25.00","","","","COMPLETE","Lunch","Pat Sample","Your Cash"',
      '"t2","2026-12-05 10:00:00 EST","P2P","USD","$40.00","$0","$40.00","","","","COMPLETE","Thanks","Lee Sample","Your Cash"',
      '"t3","2026-12-08 10:00:00 EST","Cash Card","USD","-$11.20","$0","-$11.20","","","","COMPLETE","","Taco Stand","Visa Debit 0000"',
    ].join('\n'))).toEqual([-25, 40, -11.2])
  })
})
