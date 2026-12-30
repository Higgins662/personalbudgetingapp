/**
 * Turns uploaded statements and the user's choices into a first budget.
 *
 * suggestBudget() is what the Budget step shows; buildPlan() is what gets
 * saved. Both work from the same numbers, so what's saved is what was shown.
 * Nothing here talks to the database — see create_budget in
 * supabase/migrations for the other half.
 */
import { normalizePattern } from './fuzzyMatch'
import { depositKeys } from './transactionAnalysis'
import { detectCycle, patternKey } from './cadence'
import { isTransferOrPayment } from './transferDetection'
import { DEFAULT_CATEGORIES, DEFAULT_INCOME } from './seedData'
import { DEFAULT_GOALS } from './goalSeedData'

/** Costs a savings target can't simply shave a percentage off. */
const FIXED_COSTS = ['Mortgage/Rent', 'Vehicle Payments', 'Insurance', 'Savings']

const DAY = 24 * 60 * 60 * 1000
const MONTH = 30.44 // days, on average
const TIMES_A_MONTH = { weekly: 52 / 12, biweekly: 26 / 12, semimonthly: 2, monthly: 1, quarterly: 1 / 3 }
const sum = (list, value) => list.reduce((s, x) => s + value(x), 0)

/** How many months a set of transactions covers, first day to last. At least 1. */
export function monthsCovered(transactions) {
  const dates = transactions.map(t => t.date).sort()
  if (!dates.length) return 1
  return Math.max(1, ((Date.parse(dates.at(-1)) - Date.parse(dates[0])) / DAY + 1) / MONTH)
}

/**
 * What these transactions come to in a typical month.
 *
 * Bills and paychecks go by how often they come: a mortgage paid on the 2nd
 * of November and December is one payment a month, though only 31 days of
 * history lie between them. Everything else is averaged over the account's
 * own history — not the longest one, which would make a one-month checking
 * account look twelve times too small beside a year of card statements.
 */
function perMonth(transactions, history) {
  const streams = {}
  for (const t of transactions) {
    (streams[`${t.account} ${t.amount > 0} ${t.income ?? patternKey(t.description)}`] ??= []).push(t)
  }
  return sum(Object.values(streams), own => {
    const { months, end } = history[own[0].account]
    const total = sum(own, t => t.amount)
    const cycle = detectCycle(own)
    const dates = [...new Set(own.map(t => t.date))].sort()
    const quiet = (Date.parse(end) - Date.parse(dates.at(-1))) / DAY
    if (!cycle || quiet > 1.5 * cycle.medianGap) return total / months // irregular, or it has stopped
    return (total / dates.length) * (TIMES_A_MONTH[cycle.cycle] ?? MONTH / cycle.medianGap)
  })
}

/**
 * @param {Object} choices
 *   accounts     — [{ name, colMap, transactions }]
 *   assignments  — { [payee pattern]: categoryId }
 *   yearlyKeys   — Set of payee patterns that are yearly costs
 *   incomeSelections — { [deposit key]: { checked, label } }
 *   categories   — [{ id, name, is_system, ... }]
 *   savingsPct   — 0–50
 *   budgetOverrides — { [categoryId]: amount }
 */
export function suggestBudget({
  accounts, assignments = {}, yearlyKeys = new Set(), incomeSelections = {},
  categories, savingsPct = 0, budgetOverrides = {},
}) {
  const history      = accounts.map(({ transactions: t }) => ({ months: monthsCovered(t), end: t.map(x => x.date).sort().at(-1) }))
  const keyOf        = depositKeys(accounts.flatMap(a => a.transactions).filter(t => t.amount > 0))
  const categoryById = Object.fromEntries(categories.map(c => [c.id, c]))

  // Decide once what every transaction is.
  const transactions = accounts.flatMap((a, account) => a.transactions.map(t => {
    const payee    = normalizePattern(t.description)
    const income   = t.amount > 0 && incomeSelections[keyOf(t)]?.checked ? keyOf(t) : null
    const category = income ? null : categoryById[assignments[payee]] ?? null
    // A deposit from a payee that's filed as spending is a refund from them.
    return { ...t, account, payee, income, category, yearly: !!category && yearlyKeys.has(payee) }
  }))
  const real = transactions.filter(t => t.category && !t.category.is_system)

  const spending = categories.filter(c => !c.is_system).flatMap(category => {
    const own = real.filter(t => t.category.id === category.id && !t.yearly)
    if (!own.length) return []
    const actual    = Math.max(0, -perMonth(own, history))
    const fixed     = FIXED_COSTS.includes(category.name)
    const suggested = Math.round(actual * (fixed ? 1 : 1 - savingsPct / 100))
    const override  = budgetOverrides[category.id]
    return [{ category, actual, fixed, budget: override ?? suggested, overridden: override !== undefined }]
  })

  const yearly = [...yearlyKeys].flatMap(payee => {
    const own = real.filter(t => t.yearly && t.payee === payee)
    if (!own.length) return []
    // With more than a year of history the same renewal shows up twice, so
    // only count the eleven months up to the latest charge.
    const latest = own.map(t => t.date).sort().at(-1)
    const cost   = -sum(own.filter(t => Date.parse(latest) - Date.parse(t.date) < 335 * DAY), t => t.amount)
    return [{ payee, label: own[0].description, category: own[0].category, budget: Math.max(0, Math.round(cost)) }]
  })

  // Sources the user gave the same name are one source.
  const sources = {}
  for (const [key, { checked, label }] of Object.entries(incomeSelections)) {
    if (!checked) continue
    const name = (label ?? '').trim() || 'Income'
    const own  = transactions.filter(t => t.income === key)
    const s    = (sources[name.toLowerCase()] ??= { label: name, keys: [], actual: 0 })
    s.keys.push(key)
    s.actual += perMonth(own, history)
  }

  return { transactions, months: history.map(h => h.months), spending, yearly, income: Object.values(sources) }
}

/** Everything to save, in the shape create_budget() takes. */
export function buildPlan({ month, accounts = [], categories = DEFAULT_CATEGORIES.map((c, i) => ({ ...c, id: i })), ...choices }) {
  const { transactions, spending, yearly, income } = suggestBudget({ accounts, categories, ...choices })
  const budgetOf = Object.fromEntries(spending.map(s => [s.category.id, s.budget]))

  // Every category gets a monthly line, used so far or not: without one,
  // nothing could be filed there later.
  const items = [
    ...categories.map(c => ({ category: c.name, label: c.name, frequency: 'monthly', budgeted: budgetOf[c.id] ?? 0 })),
    ...yearly.map(y => ({ category: y.category.name, label: y.label, frequency: 'annual', budgeted: y.budget })),
  ]
  const itemFor = (payee, category) => {
    const i = yearly.findIndex(y => y.payee === payee)
    return i === -1 ? categories.indexOf(category) : categories.length + i
  }

  const rules = {}
  for (const t of transactions) if (t.category) rules[t.payee] ??= itemFor(t.payee, t.category)

  return {
    month,
    categories: categories.map(({ id, user_id, ...c }) => c),
    accounts: accounts.map(({ name, colMap: m }) => ({
      name, col_date: m.dateCol, col_desc: m.descCol, col_amount: m.amountCol,
      col_credit: m.creditCol || null, amount_sign: m.amountSign,
    })),
    income: income.length
      ? income.map(s => ({ label: s.label, budgeted: Math.round(s.actual) }))
      : accounts.length ? [{ label: 'Income', budgeted: 0 }] : DEFAULT_INCOME,
    items,
    goals: DEFAULT_GOALS,
    transactions: transactions.map(t => {
      const source = income.findIndex(s => s.keys.includes(t.income))
      return {
        account: t.account, date: t.date, description: t.description, amount: t.amount,
        item:    t.category ? itemFor(t.payee, t.category) : null,
        income:  source === -1 ? null : source,
        source:  source === -1 ? null : 'income',
        // Card payments and transfers are kept but never counted — including
        // the card's own record of being paid, which nobody files by hand.
        ignored: !!t.category?.is_system
          || (t.amount > 0 && source === -1 && !t.category && isTransferOrPayment(t.description, t.amount)),
      }
    }),
    rules: Object.entries(rules).map(([pattern, item]) => ({ pattern, item })),
  }
}
