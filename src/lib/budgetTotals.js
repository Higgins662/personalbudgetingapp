/**
 * Budget totals for the month on screen.
 *
 * Yearly costs are spread over twelve months. They must come from the year
 * the viewed month belongs to (`annualForMonth`), not from whichever year is
 * newest: otherwise every 2026 month changes once a 2027 period exists.
 * `annual` is the year picked on the Yearly tab and only feeds that tab.
 */

export function isSystemCategory(row, categories) {
  if (!row.category_id) return false
  return categories.find(c => c.id === row.category_id)?.is_system === true
}

const sum = (rows, field) => rows.reduce((s, r) => s + (r[field] || 0), 0)
const rate = (net, income) => (income > 0 ? Math.round((net / income) * 100) : 0)

export function computeTotals({ income, monthly, annual, annualForMonth, categories }) {
  const visible  = rows => rows.filter(r => !isSystemCategory(r, categories))
  const active   = rows => visible(rows).filter(r => r.enabled !== false)
  const disabled = rows => visible(rows).filter(r => r.enabled === false).length

  const activeIncome   = active(income)
  const activeMonthly  = active(monthly)
  const activeAnnual   = active(annual)
  const activeMonthsYr = active(annualForMonth)

  const budgetedIncome   = sum(activeIncome, 'budgeted')
  const actualIncome     = sum(activeIncome, 'actual')
  const budgetedMonthly  = sum(activeMonthly, 'budgeted')
  const actualMonthly    = sum(activeMonthly, 'actual')
  const budgetedExpenses = budgetedMonthly + sum(activeMonthsYr, 'budgeted') / 12
  const actualExpenses   = actualMonthly   + sum(activeMonthsYr, 'actual')   / 12
  const netBudgeted      = budgetedIncome - budgetedExpenses
  const netActual        = actualIncome   - actualExpenses

  return {
    budgetedIncome, actualIncome,
    budgetedMonthly, actualMonthly,
    budgetedAnnual: sum(activeAnnual, 'budgeted'), actualAnnual: sum(activeAnnual, 'actual'),
    budgetedExpenses, actualExpenses,
    netBudgeted, netActual,
    savingsRateBudgeted: rate(netBudgeted, budgetedIncome),
    savingsRateActual:   rate(netActual, actualIncome),
    disabledIncome:  disabled(income),
    disabledMonthly: disabled(monthly),
    disabledAnnual:  disabled(annualForMonth),
  }
}

/**
 * Percent over budget last period, or null if it wasn't by more than 15%.
 * Worked out from last period as it stands now. The database also stores a
 * flag, but sets it when the new month opens, which is usually before last
 * month's statement has been imported.
 */
export function overspend(lastPeriodItem) {
  const { actual = 0, budgeted = 0 } = lastPeriodItem ?? {}
  if (!(budgeted > 0)) return null
  const pct = Math.round((actual / budgeted - 1) * 100)
  return pct > 15 ? pct : null
}

/**
 * How much of a budget is used. `pct` is the true figure (180 when 80% over);
 * `barWidth` is what fits in a progress bar. pct is null with no budget set.
 */
export function budgetUse(actual, budgeted) {
  const pct = budgeted > 0 ? Math.round((actual / budgeted) * 100) : null
  return {
    pct,
    over: actual > budgeted,
    barWidth: pct === null ? (actual > 0 ? 100 : 0) : Math.min(100, Math.max(0, pct)),
  }
}
