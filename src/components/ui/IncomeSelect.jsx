import { useState } from 'react'

const REFUND      = '__refund__'
const NON_PAYROLL  = '__non_payroll__'
const NEW_INCOME   = '__new__'

/**
 * Dropdown for saying what a deposit was: income, a refund that comes off a
 * category's spending, or something to leave out of the budget altogether.
 *
 * Props:
 *   incomeItems    — this user's income_items
 *   refundTargets  — [{ id, label }] from refundTargets() below
 *   value          — the assigned income item or expense item id, or ''
 *   status         — 'refund' | 'non_payroll_deposit' | null — set when the
 *                     deposit is left out of the budget
 *   onSelectIncome — (incomeItemId) => void
 *   onSelectRefund — (expenseItemId) => void
 *   onMarkAs       — (reason: 'refund' | 'non_payroll_deposit') => void
 *   onCreateIncome — (label) => Promise<newIncomeItemId | null>
 *   placeholder    — string shown when nothing is selected
 *   suggestedName  — filled in when adding a new income line
 */
export default function IncomeSelect({
  incomeItems,
  refundTargets = [],
  value = '',
  status = null,
  onSelectIncome,
  onSelectRefund,
  onMarkAs,
  onCreateIncome,
  placeholder = 'Choose income source…',
  suggestedName = '',
}) {
  const [addingNew, setAddingNew] = useState(false)
  const [newLabel,  setNewLabel]  = useState(suggestedName)
  const [creating,  setCreating]  = useState(false)

  const selectValue = status === 'refund' ? REFUND
    : status === 'non_payroll_deposit' ? NON_PAYROLL
    : value || ''

  function handleChange(e) {
    const v = e.target.value
    if (v === NEW_INCOME)  { setAddingNew(true); return }
    if (v === REFUND)      { onMarkAs('refund'); return }
    if (v === NON_PAYROLL) { onMarkAs('non_payroll_deposit'); return }
    if (refundTargets.some(t => t.id === v)) onSelectRefund(v)
    else if (v) onSelectIncome(v)
  }

  async function handleCreate() {
    if (!newLabel.trim()) return
    setCreating(true)
    const newId = await onCreateIncome(newLabel.trim())
    setCreating(false)
    if (newId) { setAddingNew(false); setNewLabel('') }
  }

  if (addingNew) {
    return (
      <div className="income-select-new">
        <input
          value={newLabel}
          onChange={e => setNewLabel(e.target.value)}
          placeholder="New income source name"
          autoFocus
          onKeyDown={e => e.key === 'Enter' && handleCreate()}
        />
        <button className="btn btn-p" style={{ padding: '.3rem .6rem', fontSize: '.75rem' }}
          onClick={handleCreate} disabled={creating || !newLabel.trim()}>
          {creating ? '…' : 'Add'}
        </button>
        <button className="btn btn-g" style={{ padding: '.3rem .6rem', fontSize: '.75rem' }}
          onClick={() => { setAddingNew(false); setNewLabel('') }}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <select className="cell-select grouped-expense-select" value={selectValue} onChange={handleChange}>
      <option value="" disabled>{placeholder}</option>
      <optgroup label="Income">
        {incomeItems.map(inc => <option key={inc.id} value={inc.id}>{inc.label}</option>)}
        <option value={NEW_INCOME}>+ Add new income source…</option>
      </optgroup>
      {refundTargets.length > 0 && (
        <optgroup label="Refund — take it off">
          {refundTargets.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </optgroup>
      )}
      <optgroup label="Leave out of the budget">
        <option value={REFUND}>Refund, category doesn't matter</option>
        <option value={NON_PAYROLL}>One-off deposit, not income</option>
      </optgroup>
    </select>
  )
}

/** Where a refund can go: each category's monthly item, plus yearly items. */
export function refundTargets(expenseItems, categories) {
  return (categories ?? []).filter(c => !c.is_system).flatMap(c => {
    const items   = expenseItems.filter(e => e.category_id === c.id)
    const monthly = items.find(e => e.frequency !== 'annual')
    return [
      ...(monthly ? [{ id: monthly.id, label: c.name }] : []),
      ...items.filter(e => e.frequency === 'annual').map(e => ({ id: e.id, label: `${e.label} (yearly)` })),
    ]
  })
}
