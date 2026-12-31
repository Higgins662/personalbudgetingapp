import { addMonths } from './periods'

/** How far back to start again, to catch charges that posted late. Repeats are skipped. */
const OVERLAP_DAYS = 7
const FIRST_IMPORT_MONTHS = 3

/** Behind enough that it's worth fetching again. */
const STALE_DAYS = 7

const parts = s => s.split('-').map(Number)
const utc   = s => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d) }

// Both ends of this are UTC, so the calendar date can't drift.
export const addDays = (dateStr, n) => new Date(utc(dateStr) + n * 86400000).toISOString().slice(0, 10)
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000)

/**
 * The dates to ask the bank for, so nobody has to work out where they left off.
 * A first import takes the last three full months, which gives a better
 * picture than one.
 */
export function downloadDates(transactions, accountId, today) {
  let last = null
  for (const t of transactions) {
    if (accountId && t.bank_account_id === accountId && t.date <= today && (!last || t.date > last)) last = t.date
  }
  return {
    last,
    from: last ? addDays(last, -OVERLAP_DAYS) : addMonths(today, -FIRST_IMPORT_MONTHS),
    to: today,
    stale: !last || daysBetween(last, today) > STALE_DAYS,
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 'Dec 5', or 'Dec 5, 2025' when it isn't this year. */
export function shortDate(dateStr, today) {
  const [y, m, d] = parts(dateStr)
  return `${MONTHS[m - 1]} ${d}${y === parts(today)[0] ? '' : `, ${y}`}`
}

export const dateSpan = ({ from, to }) => `${shortDate(from, to)} – ${shortDate(to, to)}`
