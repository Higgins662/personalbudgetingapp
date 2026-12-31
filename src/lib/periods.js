/**
 * Budget month/year arithmetic on plain 'YYYY-MM-DD' strings.
 *
 * Dates here are calendar labels, not instants, so nothing goes through
 * toISOString(): that converts to UTC, which moves the date back a day east
 * of London and forward a day on US evenings.
 */

const pad = n => String(n).padStart(2, '0')

/** The user's own calendar date, as 'YYYY-MM-DD'. */
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const startOfMonth = (d = new Date()) => `${localDate(d).slice(0, 7)}-01`
export const startOfYear  = (d = new Date()) => `${localDate(d).slice(0, 4)}-01-01`

export function addMonths(dateStr, n) {
  const [y, m] = dateStr.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}-01`
}

export const addYears = (dateStr, n) => `${Number(dateStr.slice(0, 4)) + n}-01-01`

/** The yearly period a month belongs to: '2026-12-01' → '2026-01-01'. */
export const yearOfMonth = monthStart => `${monthStart.slice(0, 4)}-01-01`

/**
 * Nearest period before/after `current` that actually exists, or null.
 * Months are only created when someone opens the app, so a user who skips a
 * month has a gap — stepping by exactly one month would strand them.
 */
export const previousAvailable = (available, current) =>
  available.filter(p => p < current).sort().at(-1) ?? null
export const nextAvailable = (available, current) =>
  available.filter(p => p > current).sort()[0] ?? null

/**
 * Which month to show first: the current one if it has activity, otherwise
 * the most recent month that does, otherwise the current one.
 */
export function landingMonth(available, monthsWithActivity, fallback) {
  const newestFirst = [...available].sort().reverse()
  return newestFirst.find(m => monthsWithActivity.has(m)) ?? newestFirst[0] ?? fallback
}
