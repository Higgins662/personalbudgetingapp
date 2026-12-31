/**
 * Reading bank statements.
 *
 * readStatement(text) turns whatever a bank exported into headers, rows and
 * a best guess at what each column means. extractTransactions() then applies
 * a column mapping, guessed or corrected by the user. Everything runs in the
 * browser: the file itself is never uploaded.
 *
 * Amounts are stored one way throughout the app: money out is negative,
 * money in is positive.
 */

import { isCardPayment } from './transferDetection'

// ── Text → table ────────────────────────────────────────────────────────────

/** Split delimited text into records. Quoted cells may hold delimiters,
 *  doubled quotes and line breaks. */
function toRecords(text, delimiter) {
  const records = []
  let record = [], cell = '', quoted = false
  const endRecord = () => { record.push(cell.trim()); records.push(record); record = []; cell = '' }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    }
    else if (ch === '"' && !cell.trim()) { quoted = true; cell = '' }
    else if (ch === delimiter) { record.push(cell.trim()); cell = '' }
    else if (ch === '\n') endRecord()
    else if (ch !== '\r') cell += ch
  }
  if (cell || record.length) endRecord()
  return records.filter(r => r.some(Boolean))
}

function detectDelimiter(text) {
  const sample = text.slice(0, 4000)
  const count = d => sample.split(d).length
  return [',', ';', '\t'].reduce((best, d) => (count(d) > count(best) ? d : best), ',')
}

const DATE_HEADER   = /\bdate(time)?\b/i
const AMOUNT_HEADER = /amount|debit|credit|withdrawal|deposit|charge|\bpaid\b|^(gross|net)$/i

const looksLikeData = record =>
  record.some(c => parseDate(c)) && record.some(c => /\d/.test(c) && !parseDate(c) && !isNaN(parseAmount(c)))

/** The header is the first line naming both a date and an amount. Some banks
 *  put a summary block above it, and some have no header at all. */
function findHeader(records) {
  return records.slice(0, 40).findIndex(r =>
    r.some(c => DATE_HEADER.test(c)) && r.some(c => AMOUNT_HEADER.test(c)) && !looksLikeData(r))
}

/** Column names for a file without any. */
function inventHeaders(records) {
  const width = Math.max(...records.map(r => r.length))
  const share = (col, test) => records.filter(r => test(r[col] ?? '')).length / records.length
  const cols = [...Array(width).keys()]

  const date   = cols.find(c => share(c, v => !!parseDate(v)) > 0.8)
  const amount = cols.find(c => c !== date && share(c, v => /\d[.,]\d{2}\D*$/.test(v) && !isNaN(parseAmount(v))) > 0.8)
  const text   = cols.filter(c => c !== date && c !== amount)
    .map(c => [c, records.reduce((s, r) => s + (r[c] ?? '').length, 0)])
    .sort((a, b) => b[1] - a[1])[0]?.[0]

  return cols.map(c => c === date ? 'Date' : c === amount ? 'Amount' : c === text ? 'Description' : `Column ${c + 1}`)
}

/** Two columns can share a name; rows are keyed by name, so make it unique. */
function uniqueNames(headers) {
  const seen = {}
  return headers.map((h, i) => {
    const name = h || `Column ${i + 1}`
    seen[name] = (seen[name] || 0) + 1
    return seen[name] === 1 ? name : `${name} (${seen[name]})`
  })
}

/**
 * Read a statement.
 * @returns {{ headers: string[], rows: Object[], colMap: Object, signed: boolean }}
 *   rows are keyed by header. colMap is a guess for the user to confirm.
 *   signed: amounts had no minus signs and took them from a type column.
 */
export function readStatement(text) {
  const clean   = (text ?? '').replace(/^\uFEFF/, '')
  const records = toRecords(clean, detectDelimiter(clean))
  if (!records.length) return { headers: [], rows: [], signed: false, colMap: guessColMap([], []) }

  let at = findHeader(records)
  let headers, body
  if (at === -1 && looksLikeData(records[0])) {
    headers = inventHeaders(records)
    body = records
  } else {
    at = Math.max(at, 0)
    headers = uniqueNames(records[at])
    body = records.slice(at + 1)
  }

  const rows = body.map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])))
  const signed = signFromTypeColumn(headers, rows)
  return { headers, rows, signed, colMap: guessColMap(headers, rows) }
}

/**
 * The layout this account used last time, if the file still looks the same;
 * otherwise the fresh guess. `account` is a bank_accounts row or null.
 */
export function layoutFor({ headers, colMap, signed }, account) {
  const saved = [account?.col_date, account?.col_desc, account?.col_amount, account?.col_credit].filter(Boolean)
  if (!account?.col_date || !saved.every(c => headers.includes(c))) return colMap
  return {
    dateCol:    account.col_date,
    descCol:    account.col_desc,
    amountCol:  account.col_amount,
    creditCol:  account.col_credit ?? '',
    // Once a Debit/Credit column has supplied the sign, there's nothing to flip.
    amountSign: signed ? 'negative' : account.amount_sign ?? 'negative',
  }
}

/** What's missing from a mapping, in words, or '' if it's complete. */
export function mappingProblem({ dateCol, descCol, amountCol, creditCol, amountSign }) {
  if (!dateCol || !descCol) return 'Please select the Date and Description columns.'
  if (amountSign === 'split' && (!amountCol || !creditCol)) return 'Please select both the money-out and money-in columns.'
  if (!amountCol) return 'Please select the Amount column.'
  return ''
}

/**
 * Some banks list every amount as positive and say which way it went in
 * another column ("Debit"/"Credit"). Fold that into the amount so the rest of
 * the app sees one signed number.
 */
function signFromTypeColumn(headers, rows) {
  const amountCol = headers.find(h => /amount/i.test(h))
  if (!amountCol || !rows.length) return false
  const amounts = rows.map(r => parseAmount(r[amountCol])).filter(n => !isNaN(n))
  if (!amounts.length || amounts.some(n => n < 0)) return false

  const DEBIT = /^(debit|dr|d|withdrawal)$/i, CREDIT = /^(credit|cr|c|deposit)$/i
  const typeCol = headers.find(h => {
    const vals = rows.map(r => r[h]).filter(Boolean)
    return vals.length && vals.every(v => DEBIT.test(v) || CREDIT.test(v)) && vals.some(v => DEBIT.test(v))
  })
  if (!typeCol) return false
  for (const r of rows) if (DEBIT.test(r[typeCol]) && r[amountCol]) r[amountCol] = `-${r[amountCol].replace(/^\+/, '')}`
  return true
}

// ── What each column means ──────────────────────────────────────────────────

/** One column for money out and another for money in, or null. */
function splitColumns(headers) {
  const find = re => headers.find(h => re.test(h))
  // Both words in one header ("Credit/Debit") is a type column, not a pair.
  const debit  = headers.find(h => /debit|withdrawal|charge|money out|paid out/i.test(h) && !/credit|deposit/i.test(h))
  const credit = find(/^(?!.*(debit|withdrawal)).*(credit|deposit|money in|paid in)/i)
             ?? find(/^payments?( amount)?$/i)
  return debit && credit && debit !== credit ? { debit, credit } : null
}

/** Guess the column for each field. Anything unclear is left blank. */
export function guessColMap(headers, rows = []) {
  const find = (...res) => { for (const re of res) { const h = headers.find(h => re.test(h)); if (h) return h } return '' }
  const split = splitColumns(headers)
  const amountCol = split?.debit ?? find(/amount/i, /debit|withdrawal/i, /^net$/i, /^gross$/i)

  const map = {
    dateCol:   find(/transaction date|trans\.? date/i, DATE_HEADER, /date/i),
    descCol:   find(/description|\bdesc\b/i, /payee|merchant|narrative|details/i, /memo|\bname\b/i, /^notes?$/i),
    amountCol,
    creditCol: split?.credit ?? '',
    amountSign: split ? 'split' : 'negative',
  }
  if (!split) map.amountSign = guessSign(rows, map)
  return map
}

/**
 * Which way round is a single amount column? Checking accounts show spending
 * as negative; several card issuers show it as positive.
 *
 * A column that says which rows are purchases settles it. So does a card
 * payment, which always runs opposite to purchases. Without either, a file that is nearly all positive is a card's purchase list, unless
 * the positives look like deposits.
 */
export function guessSign(rows, { descCol, amountCol }) {
  const typeCol = Object.keys(rows[0] ?? {}).find(h => /\btype$/i.test(h))
  const parsed = rows
    .map(r => ({ desc: r[descCol] ?? '', n: parseAmount(r[amountCol]), bought: /^(purchase|sale)$/i.test(r[typeCol] ?? '') }))
    .filter(r => !isNaN(r.n) && r.n !== 0)
  if (!parsed.length) return 'negative'

  const bought = parsed.filter(r => r.bought)
  if (bought.length) return bought.filter(r => r.n > 0).length > bought.length / 2 ? 'positive' : 'negative'

  const others = parsed.filter(r => !isCardPayment(r.desc))
  const positive = others.filter(r => r.n > 0).length
  const payments = parsed.filter(r => isCardPayment(r.desc))
  if (payments.length && others.length) {
    if (payments.every(r => r.n < 0) && positive > others.length / 2) return 'positive'
    if (payments.every(r => r.n > 0) && positive < others.length / 2) return 'negative'
  }
  const deposits = others.filter(r => r.n > 0 && /payroll|direct dep|deposit|interest|transfer|salary|dividend/i.test(r.desc)).length
  return others.length >= 3 && positive / others.length > 0.8 && deposits < positive / 4 ? 'positive' : 'negative'
}

// ── Rows → transactions ─────────────────────────────────────────────────────

/**
 * Apply a column mapping.
 * @param {Object} colMap { dateCol, descCol, amountCol, creditCol, amountSign }
 *   amountSign: 'negative' — money out is negative in the file
 *               'positive' — money out is positive in the file
 *               'split'    — amountCol is money out, creditCol is money in
 */
export function extractTransactions(rows, colMap, bankAccountId) {
  const { dateCol, descCol, amountCol, amountSign = 'negative', creditCol = '' } = colMap
  const results = []

  for (const row of rows) {
    const date        = parseDate(row[dateCol])
    const description = row[descCol]?.replace(/\s+/g, ' ').trim()
    if (!date || !description) continue

    const amount = amountSign === 'split' && creditCol
      ? splitAmount(parseAmount(row[amountCol]), parseAmount(row[creditCol]))
      : parseAmount(row[amountCol]) * (amountSign === 'positive' ? -1 : 1)
    if (!amount) continue // blank, zero or unreadable

    results.push({ bank_account_id: bankAccountId, date, description, amount, ignored: false, applied: false })
  }
  return results
}

/** Banks disagree on whether the money-out column is signed, so ignore it. */
function splitAmount(debit, credit) {
  if (debit)  return -Math.abs(debit)
  if (credit) return Math.abs(credit)
  return 0
}

/** In/out totals for the mapping screen, so a file read backwards is obvious. */
export function summarize(transactions) {
  const side = keep => {
    const list = transactions.filter(t => keep(t.amount))
    return { count: list.length, total: Math.abs(list.reduce((s, t) => s + t.amount, 0)) }
  }
  return { out: side(a => a < 0), in: side(a => a > 0) }
}

/**
 * '-84.32', '(84.32)', '$(84.32)', '- $84.32', '84.32-' and '84.32 DR' are
 * all negative; '1,234.56' and '84.32 CR' are positive. NaN if unreadable.
 */
export function parseAmount(str) {
  const s = (str ?? '').replace(/\u2212/g, '-').trim()
  if (!s) return NaN
  const digits = s.replace(/[^\d.]/g, '')
  if (!/\d/.test(digits)) return NaN
  if (/[a-z]/i.test(s.replace(/\b(cr|dr|usd)\b/gi, ''))) return NaN // '#1234 POS' is not money
  const negative = /^\W*\(.*\)$/.test(s) || /^\W*-/.test(s) || /-$/.test(s) || /\bdr$/i.test(s)
  return (negative ? -1 : 1) * parseFloat(digits)
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/**
 * A bank's date as 'YYYY-MM-DD', or null. Works on the text alone, never
 * through a Date, so the user's time zone can't move it to another day.
 * All-number dates are read US-style (month first) unless that's impossible.
 */
export function parseDate(str) {
  const s = (str ?? '').trim()
  let m, y, mo, d
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/)))        [, y, mo, d] = m
  else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?: .*)?$/))) [, mo, d, y] = m
  else if ((m = s.match(/^(20\d{2})(\d{2})(\d{2})$/)))                          [, y, mo, d] = m
  else if ((m = s.match(/^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i)))         { mo = MONTHS.indexOf(m[1].toLowerCase()) + 1; d = m[2]; y = m[3] }
  else if ((m = s.match(/^(\d{1,2})[- ]([a-z]{3})[a-z]*[- ](\d{4}|\d{2})$/i)))  { mo = MONTHS.indexOf(m[2].toLowerCase()) + 1; d = m[1]; y = m[3] }
  else return null

  ;[y, mo, d] = [y, mo, d].map(Number)
  if (y < 100) y += 2000
  if (mo > 12 && d <= 12) [mo, d] = [d, mo]
  const real = new Date(Date.UTC(y, mo - 1, d))
  if (real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d) return null // 31 Feb, month 0
  return real.toISOString().slice(0, 10)
}

// ── Duplicates ──────────────────────────────────────────────────────────────

export const signature = r =>
  `${r.bank_account_id ?? ''}|${r.date}|${Number(r.amount).toFixed(2)}|${(r.description || '').trim().toUpperCase()}`

/**
 * Leave out rows that are already saved, so overlapping exports are safe.
 * Counted, not just matched: two identical coffees on one day are two
 * purchases, so if the file has two and one is saved, one is new.
 * @returns {{ fresh: Object[], skipped: number }}
 */
export function withoutDuplicates(rows, saved) {
  const left = new Map()
  for (const r of saved) left.set(signature(r), (left.get(signature(r)) ?? 0) + 1)
  const fresh = rows.filter(r => {
    const n = left.get(signature(r)) ?? 0
    if (n > 0) left.set(signature(r), n - 1)
    return n === 0
  })
  return { fresh, skipped: rows.length - fresh.length }
}
