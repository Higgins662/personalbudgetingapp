import React, { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useGlobalPatterns } from '../hooks/useGlobalPatterns'
import { createBudget, userHasBudget } from '../lib/seed'
import { buildPlan, suggestBudget } from '../lib/setupPlan'
import { DEFAULT_CATEGORIES } from '../lib/seedData'
import { withoutDuplicates } from '../lib/csvParser'
import { startOfMonth } from '../lib/periods'
import WizardCsvStep from '../components/wizard/WizardCsvStep'
import WizardIncomeStep from '../components/wizard/WizardIncomeStep'
import WizardExpenseStep from '../components/wizard/WizardExpenseStep'
import WizardBudgetStep from '../components/wizard/WizardBudgetStep'
import StepTrack from '../components/wizard/StepTrack'
import './Onboarding.css'

class StepBoundary extends React.Component {
  constructor(p) { super(p); this.state = { error: null } }
  static getDerivedStateFromError(e) { return { error: e } }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: '1rem', color: 'var(--red)' }}>
          <strong>Something went wrong on this step.</strong>
          <pre style={{ fontSize: '.75rem', marginTop: '.5rem', whiteSpace: 'pre-wrap' }}>
            {this.state.error.message}
          </pre>
          <button className="btn btn-g" style={{ marginTop: '1rem' }}
            onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

const STEPS = [
  { label: 'Welcome' },
  { label: 'Statements' },
  { label: 'Income' },
  { label: 'Expenses' },
  { label: 'Budget' },
  { label: 'Done' },
]

// Fix #6 — bank-specific CSV export instructions
const BANK_TIPS = [
  { bank: 'Chase',           tip: 'Sign in → choose an account → Activity → Download Account Activity → select date range → CSV' },
  { bank: 'Bank of America', tip: 'Sign in → Accounts → Download → choose date range → Comma Delimited (CSV)' },
  { bank: 'Wells Fargo',     tip: 'Sign in → Accounts tab → Download Account Activity → select dates → Download (.csv)' },
  { bank: 'Truist',          tip: 'Sign in → Account Activity → Export → CSV' },
  { bank: 'Capital One',     tip: 'Sign in → account → Download Transactions → CSV' },
  { bank: 'Citi',            tip: 'Sign in → Account Details → Download → CSV' },
  { bank: 'US Bank',         tip: 'Sign in → Transactions → Download → CSV format' },
  { bank: 'Other banks',     tip: 'Look for "Download," "Export," or "Account Activity" in your online banking. Choose CSV or Comma Separated Values format.' },
]

export default function Onboarding() {
  const { user } = useAuth()
  const { suggest: suggestCategories, contribute } = useGlobalPatterns()
  const navigate  = useNavigate()

  const [step,    setStep]    = useState(1)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')

  // Only used to say hello at the end; never saved
  const [name,      setName]      = useState('')

  // Fix #6 — CSV tip panel toggle
  const [showCsvTip, setShowCsvTip] = useState(false)

  // Step 2 — CSV staging
  const [pendingBanks, setPendingBanks] = useState([])

  // Working categories
  const [categories, setCategories] = useState(
    DEFAULT_CATEGORIES.map((c, i) => ({ ...c, id: `seed-${i}`, user_id: null }))
  )

  // Step 3 — income
  const [incomeSelections, setIncomeSelections] = useState({})

  // Step 4 — expense assignments
  const [assignments, setAssignments] = useState({})

  // Step 4 — yearly payee keys (Set of payee keys flagged as annual)
  const [yearlyKeys, setYearlyKeys] = useState(new Set())

  // Step 5 — budget overrides + slider
  const [budgetOverrides, setBudgetOverrides] = useState({})
  const [savingsPct,      setSavingsPct]      = useState(0)

  const allTransactions = useMemo(() => pendingBanks.flatMap(b => b.transactions), [pendingBanks])

  const debitTx = useMemo(() => allTransactions.filter(t => t.amount < 0), [allTransactions])

  // Crowd-sourced category suggestions for these payees, looked up server-side.
  // null = still loading, so the expense step doesn't pre-fill from fuzzy
  // matches first and then never let the better suggestion in. suggest()
  // resolves to an empty Map on failure, so this can't stay null forever.
  const [globalSuggestions, setGlobalSuggestions] = useState(null)
  useEffect(() => {
    let alive = true
    setGlobalSuggestions(null)
    suggestCategories(debitTx.map(t => t.description))
      .then(map => { if (alive) setGlobalSuggestions(map) })
    return () => { alive = false }
  }, [debitTx, suggestCategories])

  // Everything the budget is worked out from — shown on step 5, saved after it.
  const choices = { accounts: pendingBanks, categories, assignments, yearlyKeys, incomeSelections, savingsPct, budgetOverrides }

  // Someone who already has a budget has no business here (old bookmark, back
  // button). If we can't tell, let them stay: saving refuses a second budget.
  useEffect(() => {
    userHasBudget(user.id).then(has => { if (has) navigate('/dashboard', { replace: true }) }).catch(() => {})
  }, [user.id, navigate])

  /** Another file for an account already added continues it, so month-by-month
   *  downloads are one account with a longer history. */
  function handleAddBank(added) {
    setPendingBanks(prev => {
      const i = prev.findIndex(b => b.name.toLowerCase() === added.name.toLowerCase())
      if (i === -1) return [...prev, added]
      const { fresh } = withoutDuplicates(added.transactions, prev[i].transactions)
      const merged = {
        ...added,
        name: prev[i].name,
        fileName: `${prev[i].fileName}, ${added.fileName}`,
        transactions: [...prev[i].transactions, ...fresh],
      }
      return prev.map((b, j) => (j === i ? merged : b))
    })
  }

  async function save(plan) {
    setLoading(true); setError('')
    const { error } = await createBudget(user.id, plan)
    setLoading(false)
    if (error) setError(`Your budget wasn't saved: ${error.message} Nothing was changed, so you can try again.`)
    return !error
  }

  async function handleSkip() {
    if (await save(buildPlan({ month: startOfMonth() }))) navigate('/dashboard', { replace: true })
  }

  async function handleNext() {
    if (step === 2 && !pendingBanks.length) return handleSkip()
    if (step === 5) {
      const plan = buildPlan({ month: startOfMonth(), ...choices })
      if (!await save(plan)) return
      for (const { pattern, item } of plan.rules) {
        const { category, frequency } = plan.items[item]
        if (!categories.find(c => c.name === category)?.is_system) contribute(pattern, category, frequency === 'annual')
      }
    }
    setError('')
    setStep(s => s + 1)
  }

  function handleFinish() {
    navigate('/dashboard', { replace: true })
  }

  function handleToggleYearly(key) {
    // User explicitly clicked — toggle on/off
    setYearlyKeys(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }

  function handleAutoSetYearly(key) {
    // Called by auto-detection — only adds, never removes user's choices
    setYearlyKeys(prev => {
      if (prev.has(key)) return prev
      const next = new Set(prev)
      next.add(key)
      return next
    })
  }

  function handleAddCategory(newCat) {
    if (categories.some(c => c.name.toLowerCase() === newCat.name.toLowerCase())) return
    setCategories(prev => [...prev, { ...newCat, id: `user-${prev.length}`, sort_order: 100 + prev.length }])
  }

  const hasBanks = pendingBanks.length > 0
  const txCount  = allTransactions.length

  // Fix #15 — "Spending Categories" count for done screen
  const activeCatCount = useMemo(() => {
    if (!assignments) return 0
    const ids = new Set(Object.values(assignments).filter(Boolean))
    return ids.size
  }, [assignments])

  return (
    <div className="wiz-overlay-page">
      <div className="wiz-modal-page fadein">

        <div className="wiz-header">
          <div className="wiz-header-top">
            <div className="wiz-logo">Setup</div>
            <img src="/brand/veravo-wordmark-reversed.svg" alt="Veravo" className="wiz-brand-mark" />
          </div>
          <StepTrack step={step} steps={STEPS} />
        </div>

        <div className="wiz-body">
          {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

          {/* Step 1: Welcome — fix #5: goal question removed */}
          {step === 1 && (
            <div className="fadein">
              <div className="wiz-step-title">Welcome! Let's get started.</div>
              <div className="wiz-step-hint">
                We'll walk you through importing your bank statements so your budget
                is built from real numbers — not guesses — from day one.
              </div>
              <div className="wiz-greeting-grid">
                <div className="wiz-field">
                  <label>Your name <span style={{ color: 'var(--ink3)', fontWeight: 400 }}>(optional)</span></label>
                  <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Sarah" autoFocus />
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Upload — fix #6: CSV export tip */}
          {step === 2 && (
            <div className="fadein">
              <div className="wiz-step-title">Upload your bank statements</div>
              <div className="wiz-step-hint">
                Export a CSV from each bank or credit card you use. We'll analyze your
                transactions to build your budget from real spending.
              </div>

              {/* Fix #6 — expandable CSV instructions */}
              <div className="wiz-csv-tip">
                <button
                  className="wiz-csv-tip-toggle"
                  onClick={() => setShowCsvTip(v => !v)}
                >
                  {showCsvTip ? '▲' : '▼'} How do I export a CSV from my bank?
                </button>
                {showCsvTip && (
                  <div className="wiz-csv-tip-body fadein">
                    {BANK_TIPS.map(({ bank, tip }) => (
                      <div key={bank} className="wiz-csv-tip-row">
                        <span className="wiz-csv-tip-bank">{bank}</span>
                        <span className="wiz-csv-tip-text">{tip}</span>
                      </div>
                    ))}
                    <p className="wiz-csv-tip-note">
                      Tip: exporting 2–3 months of history gives Veravo a more accurate
                      baseline than a single month.
                    </p>
                  </div>
                )}
              </div>

              <WizardCsvStep
                pendingBanks={pendingBanks}
                onAddBank={handleAddBank}
                onRemoveBank={i => setPendingBanks(prev => prev.filter((_, idx) => idx !== i))}
              />
            </div>
          )}

          {/* Step 3: Income */}
          {step === 3 && (
            <div className="fadein">
              <div className="wiz-step-title">Which deposits are income?</div>
              <div className="wiz-step-hint">
                We found {allTransactions.filter(t => t.amount > 0).length} deposits
                across your statements.
              </div>
              <WizardIncomeStep
                transactions={allTransactions}
                selections={incomeSelections}
                onChange={setIncomeSelections}
              />
            </div>
          )}

          {/* Step 4: Categorize */}
          {step === 4 && (
            <StepBoundary key={step}><div className="fadein">
              <div className="wiz-step-title">Categorize your spending</div>
              <div className="wiz-step-hint">
                Assign each payee to a category. We've pre-matched what we can —
                review the rest and click the right category for each one.
              </div>
              <WizardExpenseStep
                transactions={debitTx}
                categories={categories}
                assignments={assignments}
                yearlyKeys={yearlyKeys}
                globalSuggestions={globalSuggestions}
                onChange={setAssignments}
                onSetYearly={handleAutoSetYearly}
                onToggleYearly={handleToggleYearly}
                onAddCategory={handleAddCategory}
              />
            </div>
          </StepBoundary>
          )}

          {/* Step 5: Budget */}
          {step === 5 && (
            <div className="fadein">
              <div className="wiz-step-title">Set your budget</div>
              <div className="wiz-step-hint">
                Based on your real spending, here's a suggested budget. Use the slider
                to set a savings target, or adjust any category individually.
              </div>
              <WizardBudgetStep
                accounts={pendingBanks}
                suggestion={suggestBudget(choices)}
                budgetOverrides={budgetOverrides}
                onOverridesChange={setBudgetOverrides}
                savingsPct={savingsPct}
                onSavingsPctChange={setSavingsPct}
              />
            </div>
          )}

          {/* Step 6: Done — fix #15: "Spending Categories" */}
          {step === 6 && (
            <div className="fadein" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '.75rem' }}>🎉</div>
              <div className="wiz-step-title">Your budget is ready{name ? `, ${name}` : ''}!</div>
              <div className="wiz-step-hint" style={{ marginBottom: '1.5rem' }}>
                {hasBanks
                  ? `We imported ${txCount} transactions, built your budget from real spending, and set your actuals from day one. Your Dashboard has real numbers.`
                  : 'Your budget is set up with a starting set of categories. Head to Transactions anytime to import a bank statement and populate your actuals.'}
              </div>
              <div className="wiz-summary-grid" style={{ marginBottom: '1.5rem', textAlign: 'left' }}>
                <div className="wiz-scard">
                  <div className="wiz-scard-val">{txCount}</div>
                  <div className="wiz-scard-lbl">Transactions</div>
                </div>
                <div className="wiz-scard">
                  <div className="wiz-scard-val" style={{ color: 'var(--green)' }}>
                    {Object.values(incomeSelections).filter(s => s.checked).length}
                  </div>
                  <div className="wiz-scard-lbl">Income Sources</div>
                </div>
                {/* Fix #15 — renamed from "Categories Active" */}
                <div className="wiz-scard">
                  <div className="wiz-scard-val" style={{ color: 'var(--blue)' }}>
                    {activeCatCount}
                  </div>
                  <div className="wiz-scard-lbl">Spending Categories</div>
                </div>
              </div>
              <div className="alert alert-info" style={{ textAlign: 'left', fontSize: '.84rem' }}>
                💡 At the end of each month, go to <strong>🧾 Transactions</strong> to import
                your latest statement and apply it to your budget — your actuals update automatically.
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="wiz-footer">
          {step > 1 && step < 6
            ? <button className="wiz-skip" onClick={() => setStep(s => s - 1)}>← Back</button>
            : <span style={{ flex: 1 }} />}

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <span style={{ fontSize: '.78rem', color: 'var(--ink3)' }}>Step {step} of {STEPS.length}</span>
            {step < 6 && step !== 2 && (
              <button className="wiz-skip" disabled={loading} onClick={handleSkip}>Skip setup</button>
            )}
            {step === 2 && (
              <button className="wiz-skip" disabled={loading} onClick={handleSkip}>
                Skip — set up manually
              </button>
            )}
            {step < 6 && (
              <button className="btn btn-p" disabled={loading} onClick={handleNext}>
                {loading
                  ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Working…</>
                  : step === 2 && !hasBanks ? 'Skip statements →'
                  : step === 5 ? 'Save my budget →'
                  : 'Next →'}
              </button>
            )}
            {step === 6 && (
              <button className="btn btn-p" onClick={handleFinish}>Go to Dashboard →</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
