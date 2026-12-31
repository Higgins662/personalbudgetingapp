import { findBestMatch } from './fuzzyMatch'
import { depositKeys } from './transactionAnalysis'

/** Wording that marks a deposit as pay, rather than a check, refund or
 *  transfer. Needed before counting a kind of deposit we haven't seen. */
const PAY = /payroll|direct\s?dep|dir dep|salary|wages|pay\s?check|ppd id/i

/** Income is one line per bank: everything counted as income from a bank's
 *  statement adds up on that line. */
export const incomeLineName = bankName => `Direct Deposit ${bankName}`

/**
 * The income lines a deposit into this bank can go to: the bank's own, or any
 * line not tied to a bank yet. Never another bank's.
 * @param {string} [currentId] — keep this one in the list even so, because a
 *   row filed elsewhere earlier still has to show where it is
 */
export function incomeLinesFor(income, bankId, currentId) {
  const own   = income.filter(i => bankId && i.bank_account_id === bankId)
  const lines = own.length ? own : income.filter(i => !i.bank_account_id)
  const current = income.find(i => i.id === currentId)
  return current && !lines.includes(current) ? [...lines, current] : lines
}

/**
 * Add new deposits to their bank's income line.
 *
 * A deposit counts if it reads like pay, or if the same kind was counted
 * before. Anything else is left for the user: a deposit isn't income just
 * because it landed.
 *
 * @param {Array}  transactions — new rows, all from one bank's statement
 * @param {Array}  income       — income_items
 * @param {Array}  saved        — the user's existing transactions
 * @param {string} [bankId]     — null while the bank is still being added
 */
export function matchIncome(transactions, income, saved = [], bankId = null) {
  const lines  = incomeLinesFor(income, bankId)
  const linked = saved.filter(t => t.amount > 0 && t.matched_income_id)
  const keyOf  = depositKeys([...transactions, ...linked].filter(t => t.amount > 0))
  const known  = new Map(linked.map(t => [keyOf(t), t.matched_income_id]))

  return transactions.map(tx => {
    if (tx.amount <= 0 || tx.ignored || tx.matched_income_id || tx.matched_expense_id) return tx
    const before = known.get(keyOf(tx))
    if (!before && !PAY.test(tx.description)) return tx

    const line = lines.length === 1 ? lines[0]
      : lines.find(l => l.id === before) ?? findBestMatch(tx.description, lines)?.item
    return line ? { ...tx, matched_income_id: line.id, matched_source: 'income' } : tx
  })
}
