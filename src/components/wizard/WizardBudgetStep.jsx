import { fmt } from '../../lib/format'
import './WizardSteps.css'

/**
 * Step 5: Set your budget.
 *
 * Props:
 *   accounts        — [{ name }] — the statements this is based on
 *   suggestion      — from suggestBudget() in lib/setupPlan
 *   budgetOverrides — { [categoryId]: manualAmount } — controlled from parent
 *   onOverridesChange — (overrides) => void
 *   savingsPct      — 0–50 — controlled from parent
 *   onSavingsPctChange — (pct) => void
 */
export default function WizardBudgetStep({
  accounts,
  suggestion: { months, spending, yearly, income },
  budgetOverrides,
  onOverridesChange,
  savingsPct,
  onSavingsPctChange,
}) {
  const sum = (list, value) => list.reduce((s, x) => s + value(x), 0)
  const monthlyIncome = sum(income, s => s.actual)
  const budgeted      = sum(spending, s => s.budget)
  const yearlyTotal   = sum(yearly, y => y.budget)
  const netMonthly    = monthlyIncome - budgeted - yearlyTotal / 12
  const saved         = sum(spending.filter(s => !s.fixed), s => Math.max(0, s.actual - s.budget))

  const inWords = n => (n < 1.5 ? '1 month' : `${Math.round(n)} months`)
  const history = new Set(months.map(inWords)).size === 1
    ? inWords(months[0])
    : accounts.map((a, i) => `${inWords(months[i])} of ${a.name}`).join(', ')

  function handleOverride(catId, val) {
    const num = parseFloat(val)
    if (isNaN(num)) return
    onOverridesChange({ ...budgetOverrides, [catId]: Math.max(0, num) })
  }

  function clearOverride(catId) {
    const next = { ...budgetOverrides }
    delete next[catId]
    onOverridesChange(next)
  }

  return (
    <div>
      <p className="wiz-step-hint">
        Based on <strong>{history}</strong>,
        here's your spending by category. Adjust the savings target or any individual amount to set your budget.
      </p>

      {/* Summary row */}
      <div className="wiz-summary-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="wiz-scard">
          <div className="wiz-scard-val v-green">{fmt(monthlyIncome)}</div>
          <div className="wiz-scard-lbl">Monthly Income</div>
        </div>
        <div className="wiz-scard">
          <div className="wiz-scard-val v-red">{fmt(budgeted + yearlyTotal / 12)}</div>
          <div className="wiz-scard-lbl">Monthly Expenses</div>
        </div>
        <div className="wiz-scard">
          <div className="wiz-scard-val" style={{ color: netMonthly >= 0 ? 'var(--green)' : 'var(--red)' }}>
            {fmt(netMonthly, { sign: true })}
          </div>
          <div className="wiz-scard-lbl">Monthly Net</div>
        </div>
      </div>

      {/* Savings target slider */}
      <div className="wiz-slider-card">
        <div className="wiz-slider-hdr">
          <span>Savings target</span>
          <span className="wiz-slider-val">{savingsPct}% less, except fixed costs</span>
        </div>
        <input
          type="range" min="0" max="50" step="1"
          value={savingsPct}
          onChange={e => onSavingsPctChange(parseInt(e.target.value))}
          className="wiz-slider"
        />
        <div className="wiz-slider-labels">
          <span>0% (spend as-is)</span>
          <span>25%</span>
          <span>50%</span>
        </div>
        {savingsPct > 0 && saved > 0 && (
          <div className="wiz-slider-impact">
            At {savingsPct}% you'd save an additional <strong className="v-green">{fmt(saved)}/month</strong>
          </div>
        )}
      </div>

      {/* Per-category budget table */}
      <div className="tbl-wrap" style={{ marginTop: '1rem' }}>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th className="r">Actual / mo</th>
              <th className="r">Budget</th>
              <th style={{ width: 32 }} />
            </tr>
          </thead>
          <tbody>
            {spending.map(({ category, actual, budget, fixed, overridden }) => {
              return (
                <tr key={category.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: category.color, flexShrink: 0, display: 'inline-block' }} />
                      <span style={{ fontSize: '.875rem' }}>{category.name}</span>
                      {fixed && savingsPct > 0 && <span style={{ fontSize: '.72rem', color: 'var(--ink3)' }}>fixed cost</span>}
                    </div>
                  </td>
                  <td className="r mono" style={{ fontSize: '.85rem', color: 'var(--ink3)' }}>
                    {fmt(actual)}
                  </td>
                  <td className="r">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={budget}
                      onChange={e => handleOverride(category.id, e.target.value)}
                      className="wiz-budget-input"
                      style={{ borderColor: overridden ? 'var(--blue)' : undefined }}
                    />
                  </td>
                  <td>
                    {overridden && (
                      <button
                        className="del-btn"
                        title="Reset to suggested"
                        onClick={() => clearOverride(category.id)}
                      >↺</button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td className="r mono">{fmt(sum(spending, s => s.actual))}</td>
              <td className="r mono">{fmt(budgeted)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {yearly.length > 0 && (
        <p className="wiz-step-hint" style={{ marginTop: '1rem' }}>
          Plus <strong>{fmt(yearlyTotal)}</strong> a year in yearly costs ({fmt(yearlyTotal / 12)} a month set aside):{' '}
          {yearly.map(y => `${y.label} ${fmt(y.budget)}`).join(', ')}.
        </p>
      )}
    </div>
  )
}
