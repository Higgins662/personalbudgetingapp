import { useState, useEffect, useMemo } from 'react'
import { fmt } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { MonthSelector } from '../components/ui/PeriodSelector'
import './Dashboard.css'

function buildDisabledNotice(disabledIncome, disabledMonthly, disabledAnnual) {
  const parts = []
  if (disabledIncome  > 0) parts.push(`${disabledIncome} income`)
  if (disabledMonthly > 0) parts.push(`${disabledMonthly} monthly`)
  if (disabledAnnual  > 0) parts.push(`${disabledAnnual} yearly`)
  const total = (disabledIncome || 0) + (disabledMonthly || 0) + (disabledAnnual || 0)
  return `${total} row${total === 1 ? '' : 's'} excluded from totals (${parts.join(', ')}). Enable them in their respective tabs.`
}

export default function Dashboard({ budget, goalsHook, periods, onTabChange }) {
  const { totals, categories, monthly, annualForMonth: annual, loading } = budget
  const { user } = useAuth()

  // ── Previous month's actuals (for Month in Review + MoM deltas) ──────────
  const viewingMonth = periods?.viewingMonth
  const prevMonthStart = useMemo(() => {
    if (!viewingMonth) return null
    const [y, m] = viewingMonth.split('-').map(Number)
    const d = new Date(y, m - 2, 1) // JS months 0-based → previous month
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  }, [viewingMonth])

  const prevMonthLabel = useMemo(() => {
    if (!prevMonthStart) return ''
    return new Date(prevMonthStart + 'T12:00:00').toLocaleDateString('en-US', { month: 'short' })
  }, [prevMonthStart])

  const [prevItems, setPrevItems] = useState(null) // [{item_id, actual, budgeted}] or null
  const [closeoutDismissed, setCloseoutDismissed] = useState(false)
  useEffect(() => {
    let alive = true
    setPrevItems(null)
    if (!user || !prevMonthStart) return
    ;(async () => {
      const { data: period } = await supabase
        .from('budget_periods')
        .select('id')
        .eq('user_id', user.id).eq('period_type', 'monthly').eq('period_start', prevMonthStart)
        .maybeSingle()
      if (!alive) return
      if (!period) { setPrevItems([]); return }
      const { data } = await supabase
        .from('period_items')
        .select('item_id, actual, budgeted')
        .eq('period_id', period.id)
        .eq('item_type', 'expense')
      if (alive) setPrevItems(data ?? [])
    })()
    return () => { alive = false }
  }, [user, prevMonthStart])

  if (loading) {
    return <div className="loading-center"><span className="spinner" /> Loading…</div>
  }

  const {
    budgetedIncome, actualIncome,
    budgetedExpenses, actualExpenses,
    netBudgeted, netActual,
    savingsRateBudgeted, savingsRateActual,
    disabledIncome, disabledMonthly, disabledAnnual,
  } = totals

  const goals        = goalsHook?.goals ?? []
  const goalsLoading = goalsHook?.loading
  const goalsTotals  = goalsHook?.totals ?? { totalMonthly: 0, totalSaved: 0, totalTarget: 0 }

  const activeMonthly = monthly.filter(r => r.enabled !== false)
  const activeAnnual  = annual.filter(r => r.enabled !== false)
  const allExpenses   = [
    ...activeMonthly,
    ...activeAnnual.map(e => ({ ...e, budgeted: e.budgeted / 12, actual: e.actual / 12 })),
  ]

  const catSummary = categories.filter(c => !c.is_system).map(cat => {
    const rows = allExpenses.filter(e => e.category_id === cat.id)
    const bud  = rows.reduce((s, r) => s + (r.budgeted || 0), 0)
    const act  = rows.reduce((s, r) => s + (r.actual   || 0), 0)
    const pct  = bud > 0 ? Math.min(100, Math.round((act / bud) * 100)) : 0
    return { ...cat, bud, act, pct }
  }).filter(c => c.bud > 0 || c.act > 0)

  // ── Month-over-month deltas per category (monthly items only, apples-to-apples) ──
  const itemToCat = Object.fromEntries(monthly.map(i => [i.id, i.category_id]))
  const prevActByCat = {}
  if (prevItems?.length) {
    for (const pi of prevItems) {
      const catId = itemToCat[pi.item_id]
      if (!catId) continue
      prevActByCat[catId] = (prevActByCat[catId] || 0) + (pi.actual || 0)
    }
  }
  const curActByCat = {}
  for (const item of activeMonthly) {
    curActByCat[item.category_id] = (curActByCat[item.category_id] || 0) + (item.actual || 0)
  }
  const hasPrevData = prevItems !== null && Object.keys(prevActByCat).length > 0
  const catDeltas = {}
  if (hasPrevData) {
    const allCatIds = new Set([...Object.keys(curActByCat), ...Object.keys(prevActByCat)])
    for (const id of allCatIds) {
      catDeltas[id] = (curActByCat[id] || 0) - (prevActByCat[id] || 0)
    }
  }

  // ── Month in Review: the good, the bad, the ugly ──
  const catByIdName = Object.fromEntries(categories.map(c => [c.id, c]))
  const reviewGood = catSummary
    .filter(c => c.bud > 0 && c.act <= c.bud)
    .sort((a, b) => (b.bud - b.act) - (a.bud - a.act))
    .slice(0, 3)
  const reviewBad = catSummary
    .filter(c => c.bud > 0 && c.act > c.bud)
    .sort((a, b) => (b.act - b.bud) - (a.act - a.bud))
    .slice(0, 3)
  const reviewUgly = hasPrevData
    ? Object.entries(catDeltas)
        .filter(([, d]) => d > 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([id, d]) => ({ cat: catByIdName[id], delta: d }))
        .filter(r => r.cat)
    : []
  const showReview = reviewBad.length > 0 || reviewUgly.length > 0 || (hasPrevData && reviewGood.length > 0)

  // ── Guided month closeout: fresh month + prior month exists ──
  const today = new Date()
  const dayOfMonth = today.getDate()
  const priorMonthExists = periods?.availableMonths?.includes(prevMonthStart)
  const showCloseout = !closeoutDismissed
    && periods?.isViewingCurrentMonth
    && dayOfMonth <= 10
    && priorMonthExists
    && prevMonthStart != null

  const prevMonthFullLabel = prevMonthStart
    ? new Date(prevMonthStart + 'T12:00:00').toLocaleDateString('en-US', { month: 'long' })
    : ''

  const totalDisabled = (disabledIncome || 0) + (disabledMonthly || 0) + (disabledAnnual || 0)
  const goalColors    = ['#1a3a6b', '#1a6b3a', '#b8860b', '#4a1a6b', '#0a4a4a']

  // Fix #1 — detect when everything is zero (fresh account or pre-apply)
  const allActualsZero = actualIncome === 0 && actualExpenses === 0

  return (
    <div className="fadein">
      {periods && <MonthSelector periods={periods} onTabChange={onTabChange} showRecentBadge />}

      {/* Guided month closeout */}
      {showCloseout && (
        <div className="closeout-banner">
          <div className="closeout-text">
            📬 <strong>New month!</strong> Close out {prevMonthFullLabel}: import its statement,
            review any unmatched charges, and your Month in Review will update below.
          </div>
          <div className="closeout-actions">
            <button className="btn btn-p" style={{ fontSize: '.8rem' }}
              onClick={() => onTabChange?.('transactions')}>
              ⬆ Import {prevMonthFullLabel}'s statement
            </button>
            <button className="closeout-dismiss" onClick={() => setCloseoutDismissed(true)} title="Dismiss">✕</button>
          </div>
        </div>
      )}

      {periods && !periods.isViewingCurrentMonth && (
        <div className="alert alert-info" style={{ marginBottom: '1.25rem', fontSize: '.83rem' }}>
          📅 You're viewing a past month. Numbers reflect that period's budget and actuals.
        </div>
      )}

      {/* Fix #1 — empty state banner */}
      {allActualsZero && (
        <div className="dash-empty-banner">
          <div className="dash-empty-icon">📊</div>
          <div className="dash-empty-body">
            <strong>Your actuals are all zero.</strong> Import a bank statement
            in <button className="dash-link-btn" onClick={() => onTabChange?.('transactions')}>
              🧾 Transactions
            </button> and apply it to see real numbers here. Or click any
            <strong> Actual</strong> amount in the Income or Expenses tabs to enter it manually.
          </div>
        </div>
      )}

      {/* Summary cards */}
      <div className="summary-grid">
        <SummaryCard label="Monthly Income"   budgeted={budgetedIncome}   actual={actualIncome}   color="var(--green)" />
        <SummaryCard label="Monthly Expenses" budgeted={budgetedExpenses} actual={actualExpenses} color="var(--red)" flip />
        <SummaryCard label="Net Cash Flow"    budgeted={netBudgeted}      actual={netActual}
          color={netActual >= 0 ? 'var(--green)' : 'var(--red)'} signed />
        <div className="scard">
          <div className="slabel">Savings / Month</div>
          <div className="sval v-blue">{fmt(goalsTotals.totalMonthly)}</div>
          <div className="ssub">toward your goals</div>
        </div>
      </div>

      {/* Savings rate */}
      <div className="scard" style={{ marginBottom: '1.5rem' }}>
        <div className="slabel">Savings Rate</div>
        <div className="sval" style={{ color: savingsRateActual >= 0 ? 'var(--green)' : 'var(--red)' }}>
          {savingsRateActual}%
        </div>
        <div className="ssub">Budget: {savingsRateBudgeted}%</div>
      </div>

      {/* Month in Review — the good, the bad, the ugly */}
      {showReview && (
        <div className="dash-section card mir-card" style={{ marginBottom: '1.5rem' }}>
          <div className="sec-hdr">
            <span className="sec-title">📋 Month in Review</span>
            <span className="sec-hint">
              {fmt(actualExpenses)} spent of {fmt(budgetedExpenses)} budgeted
              {actualExpenses > budgetedExpenses
                ? ` · ${fmt(actualExpenses - budgetedExpenses)} over`
                : ` · ${fmt(budgetedExpenses - actualExpenses)} under`}
            </span>
          </div>
          <div className="mir-grid">
            <div className="mir-col">
              <div className="mir-col-title good">✓ The Good</div>
              {reviewGood.length === 0
                ? <div className="mir-empty">Nothing under budget yet</div>
                : reviewGood.map(c => (
                  <div key={c.id} className="mir-row">
                    <span className="cat-dot" style={{ background: c.color }} />
                    <span className="mir-name">{c.name}</span>
                    <span className="mir-amt v-green mono">{fmt(c.bud - c.act)} left</span>
                  </div>
                ))}
            </div>
            <div className="mir-col">
              <div className="mir-col-title bad">⚠ The Bad</div>
              {reviewBad.length === 0
                ? <div className="mir-empty">Nothing over budget 🎉</div>
                : reviewBad.map(c => (
                  <div key={c.id} className="mir-row">
                    <span className="cat-dot" style={{ background: c.color }} />
                    <span className="mir-name">{c.name}</span>
                    <span className="mir-amt v-red mono">
                      {fmt(c.act - c.bud)} over{c.bud > 0 && ` (${Math.round((c.act / c.bud) * 100)}%)`}
                    </span>
                  </div>
                ))}
            </div>
            <div className="mir-col">
              <div className="mir-col-title ugly">📈 The Ugly</div>
              {reviewUgly.length === 0
                ? <div className="mir-empty">{hasPrevData ? `No big jumps vs ${prevMonthLabel}` : 'No prior month to compare yet'}</div>
                : reviewUgly.map(({ cat, delta }) => (
                  <div key={cat.id} className="mir-row">
                    <span className="cat-dot" style={{ background: cat.color }} />
                    <span className="mir-name">{cat.name}</span>
                    <span className="mir-amt v-red mono">↑ {fmt(delta)} vs {prevMonthLabel}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Category breakdown */}
      <div className="dash-section card" style={{ marginBottom: '1.5rem' }}>
        <div className="sec-hdr">
          <span className="sec-title">Spending by Category</span>
          <span className="sec-hint">Monthly equivalent · enabled rows only</span>
        </div>
        {catSummary.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📊</div>
            <div className="empty-state-title">No category data yet</div>
            <div className="empty-state-body">
              Add expenses and assign categories to see a breakdown here.
            </div>
          </div>
        ) : (
          <div className="cat-grid">
            {catSummary.map(cat => (
              <div key={cat.id} className="cat-row">
                <div className="cat-row-hdr">
                  <span className="cat-dot" style={{ background: cat.color }} />
                  <span className="cat-name">{cat.name}</span>
                  <span className="cat-amounts mono">
                    <span style={{ color: cat.pct > 100 ? 'var(--red)' : 'var(--ink2)' }}>{fmt(cat.act)}</span>
                    <span style={{ color: 'var(--ink3)' }}> / {fmt(cat.bud)}</span>
                  </span>
                </div>
                <div className="prog-bar">
                  <div className="prog-fill" style={{
                    width: `${cat.pct}%`,
                    background: cat.pct > 100 ? 'var(--red)' : cat.color,
                  }} />
                </div>
                <div className="cat-pct" style={{ color: cat.pct > 100 ? 'var(--red)' : 'var(--ink3)' }}>
                  {cat.pct}% of budget
                  {hasPrevData && catDeltas[cat.id] !== undefined && Math.abs(catDeltas[cat.id]) >= 1 && (
                    <span className={`cat-delta ${catDeltas[cat.id] > 0 ? 'up' : 'down'}`}>
                      {catDeltas[cat.id] > 0 ? '↑' : '↓'} {fmt(Math.abs(catDeltas[cat.id]))} vs {prevMonthLabel}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Savings goals progress — fix #16: goal names are clickable */}
      {!goalsLoading && goals.length > 0 && (
        <div className="dash-section card" style={{ marginBottom: '1.5rem' }}>
          <div className="sec-hdr">
            <span className="sec-title">Savings Goals Progress</span>
            <span className="sec-hint">{fmt(goalsTotals.totalSaved)} of {fmt(goalsTotals.totalTarget)} saved</span>
          </div>
          <div className="goal-bars">
            {goals.map((g, i) => {
              const pct = g.target > 0 ? Math.min(100, ((g.saved || 0) / g.target) * 100) : 0
              return (
                <div key={g.id} className="goal-bar-row">
                  <div className="goal-bar-hdr">
                    {/* Fix #16 — clickable goal name navigates to Goals tab */}
                    <button
                      className="dash-link-btn goal-name-link"
                      onClick={() => onTabChange?.('goals')}
                      title="Go to Savings Goals"
                    >
                      {g.name}
                    </button>
                    <span className="mono" style={{ fontSize: '.78rem', color: 'var(--ink3)' }}>
                      {fmt(g.saved || 0)} / {fmt(g.target || 0)}
                    </span>
                  </div>
                  <div className="prog-bar">
                    <div className="prog-fill" style={{
                      width: `${pct}%`,
                      background: goalColors[i % goalColors.length],
                    }} />
                  </div>
                </div>
              )
            })}
          </div>
          <button
            className="btn-add"
            style={{ marginTop: '.75rem' }}
            onClick={() => onTabChange?.('goals')}
          >
            Manage savings goals →
          </button>
        </div>
      )}

      {/* Disabled-rows notice — bottom of page */}
      {totalDisabled > 0 && (
        <div className="alert alert-info" style={{ fontSize: '.82rem', color: 'var(--ink3)' }}>
          ⚠️ {buildDisabledNotice(disabledIncome, disabledMonthly, disabledAnnual)}
        </div>
      )}
    </div>
  )
}

function SummaryCard({ label, budgeted, actual, color, flip = false, signed = false }) {
  return (
    <div className="scard">
      <div className="slabel">{label}</div>
      <div className="sval" style={{ color }}>
        {signed && actual > 0 ? '+' : ''}{fmt(actual)}
      </div>
      <div className="ssub">
        Budget: {signed && budgeted > 0 ? '+' : ''}{fmt(budgeted)}
        {!signed && (
          <span style={{ marginLeft: '.5rem', color: flip
            ? (actual <= budgeted ? 'var(--green)' : 'var(--red)')
            : (actual >= budgeted ? 'var(--green)' : 'var(--red)')
          }}>
            {flip
              ? (actual <= budgeted ? '✓ under' : '↑ over')
              : (actual >= budgeted ? '✓ on track' : '↓ under')}
          </span>
        )}
      </div>
    </div>
  )
}
