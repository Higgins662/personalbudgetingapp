/**
 * Transaction analysis utilities used by the onboarding wizard.
 * These run purely on the staged (in-memory) transaction arrays
 * before anything is written to the database.
 */

import { normalizePattern } from './fuzzyMatch'
import { patternKey, canonicalizeKeys } from './cadence'

/**
 * Grouping for deposits. Looser than for charges: payroll descriptions carry
 * a batch number that changes every time, and some banks add the account
 * holder's name to some deposits and not others. Without this every paycheck
 * looks like a different source.
 * @returns {(tx) => string}
 */
export function depositKeys(deposits) {
  const keyOf = t => patternKey(t.description) || normalizePattern(t.description)
  const canonical = canonicalizeKeys(deposits.map(keyOf))
  return t => canonical[keyOf(t)] ?? keyOf(t)
}

/**
 * Group transactions by normalized payee description.
 * Returns an array of payee groups sorted by total amount descending.
 *
 * @param {Array} transactions — raw transaction objects with { description, amount, date }
 * @param {'debit'|'credit'} direction
 * @returns {Array} [{ key, description, count, total, avgPerOccurrence, dates, transactions }]
 */
export function groupByPayee(transactions, direction) {
  const map = {}
  const keyOf = direction === 'credit'
    ? depositKeys(transactions.filter(t => t.amount > 0))
    : t => normalizePattern(t.description)

  for (const tx of transactions) {
    if (direction === 'debit'  && tx.amount >= 0) continue
    if (direction === 'credit' && tx.amount <= 0) continue

    const key = keyOf(tx)
    if (!key) continue

    if (!map[key]) {
      map[key] = {
        key,
        description: tx.description, // preserve original casing for display
        count: 0,
        total: 0,
        transactions: [],
      }
    }

    map[key].count += 1
    map[key].total += Math.abs(tx.amount)
    map[key].transactions.push(tx)
  }

  return Object.values(map)
    .map(g => ({
      ...g,
      total: Math.round(g.total * 100) / 100,
      avgPerOccurrence: Math.round((g.total / g.count) * 100) / 100,
    }))
    .sort((a, b) => b.total - a.total)
}

/**
 * Estimate which deposit groups are likely recurring income: more than one,
 * or big enough to be a paycheck. A payee you also buy from is refunding you.
 * Returns each group tagged with `likelyIncome: true/false`.
 */
export function tagLikelyIncome(creditGroups, transactions = []) {
  const paidTo = new Set(transactions.filter(t => t.amount < 0).map(t => patternKey(t.description)))
  return creditGroups.map(g => ({
    ...g,
    likelyIncome: !paidTo.has(g.key) && (g.count > 1 || g.avgPerOccurrence >= 500),
  }))
}

/**
 * Generate a random color from a pleasant palette for user-created categories.
 */
const RANDOM_COLORS = [
  '#e05c5c','#e07a3a','#c8a020','#7ab840','#3aaa6a',
  '#3aaab8','#3a6ab8','#6a3ab8','#a83ab8','#c83a8a',
]
let _colorIdx = 0
export function randomCategoryColor() {
  const color = RANDOM_COLORS[_colorIdx % RANDOM_COLORS.length]
  _colorIdx++
  return color
}
