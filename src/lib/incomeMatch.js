import { findBestMatch } from './fuzzyMatch'
import { depositKeys } from './transactionAnalysis'

/** Wording that marks a deposit as pay, rather than a check, refund or
 *  transfer. Needed before matching a source we haven't seen before. */
const PAY = /payroll|direct\s?dep|dir dep|salary|wages|pay\s?check|ppd id/i

/**
 * Link deposits to the user's income sources.
 *
 *   1. The same kind of deposit was linked before → same source again. This
 *      is what lets a source be renamed: "Day job" still catches
 *      "ACME PAYROLL 1234".
 *   2. It reads like pay and there's one source, or one whose name matches.
 *   3. Otherwise leave it for the user: a deposit isn't income just because
 *      it landed.
 *
 * @param {Array} transactions — new rows
 * @param {Array} sources      — income_items
 * @param {Array} saved        — the user's existing transactions
 */
export function matchIncome(transactions, sources, saved = []) {
  const linked = saved.filter(t => t.amount > 0 && t.matched_income_id && sources.some(s => s.id === t.matched_income_id))
  const keyOf  = depositKeys([...transactions, ...linked].filter(t => t.amount > 0))
  const known  = new Map(linked.map(t => [keyOf(t), t.matched_income_id]))

  return transactions.map(tx => {
    if (tx.amount <= 0 || tx.ignored || tx.matched_income_id || tx.matched_expense_id) return tx
    const id = known.get(keyOf(tx))
      ?? (PAY.test(tx.description)
        ? (sources.length === 1 ? sources[0] : findBestMatch(tx.description, sources)?.item)?.id
        : undefined)
    return id ? { ...tx, matched_income_id: id, matched_source: 'income' } : tx
  })
}
