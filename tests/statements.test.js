import { describe, it, expect } from 'vitest'
import {
  readStatement, extractTransactions, parseAmount, parseDate, withoutDuplicates, summarize, layoutFor, mappingProblem,
} from '../src/lib/csvParser'
import { isTransferOrPayment } from '../src/lib/transferDetection'
import { refundTargets } from '../src/components/ui/IncomeSelect'

/** Read a file the way the import screen does if the user accepts the guess. */
const read = (...lines) => {
  const { rows, colMap } = readStatement(lines.join('\n'))
  return extractTransactions(rows, colMap, 'b').map(t => [t.date, t.description, t.amount])
}

describe('file layouts (all invented data)', () => {
  it('one signed amount column', () => {
    expect(read('Date,Description,Amount', '01/05/2026,GROCER,-45.00', '01/06/2026,PAYROLL,"1,200.00"'))
      .toEqual([['2026-01-05', 'GROCER', -45], ['2026-01-06', 'PAYROLL', 1200]])
  })
  it('a summary block above the header', () => {
    expect(read('Description,,Summary Amt.', 'Beginning balance as of 01/01/2026,,"1,000.00"', 'Total credits,,"500.00"', '',
      'Date,Description,Amount,Running Bal.', '01/01/2026,Beginning balance as of 01/01/2026,,"1,000.00"', '01/05/2026,GROCER,"-100.00","900.00"'))
      .toEqual([['2026-01-05', 'GROCER', -100]])
  })
  it('no header at all, without losing the first row', () => {
    expect(read('"01/05/2026","-45.00","*","","GROCER STORE 12"', '"01/06/2026","-12.00","*","","CAFE"', '"01/07/2026","900.00","*","","PAYROLL"'))
      .toEqual([['2026-01-05', 'GROCER STORE 12', -45], ['2026-01-06', 'CAFE', -12], ['2026-01-07', 'PAYROLL', 900]])
  })
  it('spaces after the commas, a byte-order mark, Windows line endings', () => {
    expect(read('\uFEFFDate, Description, Amount\r', '01/05/2026, GROCER, -45.00\r')).toEqual([['2026-01-05', 'GROCER', -45]])
  })
  it('separate debit and credit columns', () => {
    expect(read('Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit',
      '2026-01-05,2026-01-06,1234,GROCER,Food,45.00,', '2026-01-07,2026-01-08,1234,GROCER,Food,,10.00'))
      .toEqual([['2026-01-05', 'GROCER', -45], ['2026-01-07', 'GROCER', 10]])
  })
  it('a Debit/Credit type column beside unsigned amounts', () => {
    expect(read('Date,Description,Amount,Type', '01/05/2026,GROCER,45.00,Debit', '01/06/2026,PAYROLL,900.00,Credit'))
      .toEqual([['2026-01-05', 'GROCER', -45], ['2026-01-06', 'PAYROLL', 900]])
  })
  it('a check-type column named Details does not become the description', () => {
    expect(read('Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #',
      'DEBIT,01/05/2026,GROCER,-45.00,DEBIT_CARD,100.00,', 'CREDIT,01/06/2026,PAYROLL,900.00,ACH_CREDIT,1000.00,'))
      .toEqual([['2026-01-05', 'GROCER', -45], ['2026-01-06', 'PAYROLL', 900]])
  })
  it('semicolons, quoted commas, and line breaks inside a cell', () => {
    expect(read('Date;Description;Amount', '01/05/2026;"GROCER; MAIN\nST";-45.00')).toEqual([['2026-01-05', 'GROCER; MAIN ST', -45]])
    expect(read('Date,Description,Amount', '01/05/2026,"GROCER, INC ""A""",-45.00')).toEqual([['2026-01-05', 'GROCER, INC "A"', -45]])
  })
  it('an empty or unreadable file gives nothing rather than an error', () => {
    expect(read('')).toEqual([])
    expect(read('hello')).toEqual([])
  })
})

describe('which way round the amounts are', () => {
  const card = ['Date,Description,Amount', '01/05/2026,GROCER,100.00', '01/07/2026,CAFE,8.00', '01/09/2026,GROCER,-30.00', '01/20/2026,AUTOPAY PAYMENT - THANK YOU,-500.00']
  it('a card file lists purchases as positive: refunds and payments come out as money in', () => {
    expect(read(...card).map(t => t[2])).toEqual([-100, -8, 30, 500])
  })
  it('a card file that already shows purchases as negative is left alone', () => {
    expect(read('Date,Description,Amount', '01/05/2026,GROCER,-100.00', '01/20/2026,Payment Thank You-Mobile,500.00').map(t => t[2])).toEqual([-100, 500])
  })
  it('purchases only, no payment to go by', () => {
    expect(read('Date,Description,Amount', '01/05/2026,GROCER,10', '01/06/2026,CAFE,8', '01/07/2026,FUEL,40', '01/08/2026,BOOKS,12').map(t => t[2])).toEqual([-10, -8, -40, -12])
  })
  it('a savings account full of deposits is not mistaken for a card', () => {
    expect(read('Date,Description,Amount', '01/05/2026,DEPOSIT,10', '01/06/2026,INTEREST,1', '01/07/2026,TRANSFER FROM CHK,40').map(t => t[2])).toEqual([10, 1, 40])
  })
  it('the mapping screen can say what it understood', () => {
    const { rows, colMap } = readStatement(card.join('\n'))
    expect(summarize(extractTransactions(rows, colMap, 'b'))).toEqual({ out: { count: 2, total: 108 }, in: { count: 2, total: 530 } })
  })
})

describe('amounts and dates', () => {
  it.each([['-84.32', -84.32], ['(84.32)', -84.32], ['($84.32)', -84.32], ['$(84.32)', -84.32], ['- $84.32', -84.32], ['-$84.32', -84.32],
    ['84.32-', -84.32], ['84.32 DR', -84.32], ['84.32 CR', 84.32], ['$1,234.56', 1234.56], ['+5', 5], ['\u22125.00', -5]])('%s', (s, n) => {
    expect(parseAmount(s)).toBe(n)
  })
  it.each(['', '*', 'n/a', 'POS 1234', '--'])('%j is not an amount', s => expect(parseAmount(s)).toBeNaN())
  it.each([['2026-01-05', '2026-01-05'], ['2026-01-05T00:00:00Z', '2026-01-05'], ['1/5/2026', '2026-01-05'], ['01-05-26', '2026-01-05'], ['20260105', '2026-01-05'],
    ['Jan 5, 2026', '2026-01-05'], ['05-Jan-2026', '2026-01-05'], ['01/05/2026 13:45', '2026-01-05'], ['25/12/2026', '2026-12-25']])('%s', (s, d) => {
    expect(parseDate(s)).toBe(d)
  })
  it.each(['', '02/31/2026', '13/13/2026', '45.00', 'GROCER', '-45.00', '1234'])('%j is not a date', s => expect(parseDate(s)).toBeNull())
})

describe('transfers and card payments', () => {
  it.each(['POWER CO BILL PAYMENT', 'CITY WATER ONLINE PAYMENT', 'INSURANCE CO AUTOPAY', 'HOME LENDER MORTGAGE PAYMENT', 'AUTO LOAN 1234', 'STUDENT LOAN SVCR',
    'WIRELESS CO AUTO PAY', 'WELLS FARGO HOME MTG PAYMENT', 'CAPITAL ONE AUTO CARPAY', 'USAA INSURANCE PAYMENT', 'NAVY FEDERAL AUTO LOAN PMT', 'TELEPHONE PAYMENT CITY',
    'VENMO PAYMENT', 'ZELLE TRANSFER TO SAM', 'PAYPAL STREAMING', 'T-MOBILE TOPUP', 'CHASE ST PARKING', 'DISCOVERY MUSEUM', 'GROCER'])('spending: %s', d => {
    expect(isTransferOrPayment(d, -50)).toBe(false)
  })
  it.each(['CHASE CREDIT CRD AUTOPAY', 'AMEX EPAYMENT ACH PMT', 'DISCOVER E-PAYMENT', 'CAPITAL ONE MOBILE PYMT', 'CRCARDPMT CAPITAL ONE 000', 'CITI AUTOPAY PAYMENT', 'APPLECARD GSBANK PAYMENT',
    'CARDMEMBER SERV WEB PYMT', 'ONLINE TRANSFER TO SAVINGS', 'MOBILE FROM ****0000 - ONLINE TRANSFER', 'ACCT TRANSFER 123'])('not spending: %s', d => {
    expect(isTransferOrPayment(d, -50)).toBe(true)
  })
  it('a payment received on a card statement is not income', () => {
    expect(isTransferOrPayment('ONLINE PAYMENT', 500)).toBe(true)
    expect(isTransferOrPayment('AUTOPAY PAYMENT - THANK YOU', 500)).toBe(true)
    expect(isTransferOrPayment('PAYROLL DIRECT DEP', 900)).toBe(false)
  })
})

describe('duplicates', () => {
  const coffee = { bank_account_id: 'b', date: '2026-01-05', amount: -4.5, description: 'CAFE' }
  it('two identical purchases in one day are both kept', () => {
    expect(withoutDuplicates([coffee, coffee], [])).toEqual({ fresh: [coffee, coffee], skipped: 0 })
  })
  it('importing the same file again adds nothing', () => {
    expect(withoutDuplicates([coffee, coffee], [coffee, coffee])).toEqual({ fresh: [], skipped: 2 })
  })
  it('an overlapping export adds only what is new, whatever the case or number format', () => {
    const saved = { ...coffee, amount: '-4.50', description: ' cafe' }
    expect(withoutDuplicates([coffee, coffee], [saved])).toEqual({ fresh: [coffee], skipped: 1 })
  })
})

describe('remembering an account’s layout', () => {
  const saved = { col_date: 'Date', col_desc: 'Memo', col_amount: 'Amount', col_credit: null, amount_sign: 'positive' }
  const file = (...lines) => readStatement(lines.join('\n'))
  it('reuses what was chosen last time, even over a different guess', () => {
    expect(layoutFor(file('Date,Description,Memo,Amount', '01/05/2026,X,GROCER,-45.00'), saved))
      .toEqual({ dateCol: 'Date', descCol: 'Memo', amountCol: 'Amount', creditCol: '', amountSign: 'positive' })
  })
  it('guesses afresh when the bank has changed its file, or the account is new', () => {
    const read = file('Date,Description,Amount', '01/05/2026,GROCER,-45.00')
    expect(layoutFor(read, saved)).toEqual(read.colMap)
    expect(layoutFor(read, null)).toEqual(read.colMap)
  })
  it('does not flip amounts twice when a Debit/Credit column already gave the sign', () => {
    const read = file('Date,Memo,Amount,Type', '01/05/2026,GROCER,45.00,Debit')
    expect(extractTransactions(read.rows, layoutFor(read, saved), 'b')[0].amount).toBe(-45)
  })
  it('says what is missing', () => {
    expect(mappingProblem({ dateCol: 'Date', descCol: 'Memo', amountCol: '', amountSign: 'negative' })).toMatch(/Amount/)
    expect(mappingProblem({ dateCol: 'Date', descCol: 'Memo', amountCol: 'Debit', creditCol: '', amountSign: 'split' })).toMatch(/money-in/)
    expect(mappingProblem({ dateCol: 'Date', descCol: 'Memo', amountCol: 'Amount', amountSign: 'negative' })).toBe('')
  })
})

it('a refund can go to any real category or yearly item, never to Transfers', () => {
  const categories = [{ id: 'c1', name: 'Shopping' }, { id: 'c2', name: 'Transfers & Payments', is_system: true }, { id: 'c3', name: 'Unused' }]
  const items = [{ id: 'm', category_id: 'c1', label: 'Shopping', frequency: 'monthly' }, { id: 'y', category_id: 'c1', label: 'Club fee', frequency: 'annual' }, { id: 't', category_id: 'c2', label: 'T', frequency: 'monthly' }]
  expect(refundTargets(items, categories)).toEqual([{ id: 'm', label: 'Shopping' }, { id: 'y', label: 'Club fee (yearly)' }])
})
