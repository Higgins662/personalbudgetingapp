import { useState, useRef } from 'react'
import { readStatement, extractTransactions, mappingProblem } from '../../lib/csvParser'
import ColumnMapper from '../transactions/ColumnMapper'

/**
 * Step 4 of the setup wizard: upload one or more bank statement CSVs.
 *
 * Unlike a single-file upload, this lets the user:
 *   1. Name a bank account ("Chase Checking")
 *   2. Upload its CSV, map columns
 *   3. See it added to a running list of "pending banks"
 *   4. Repeat for as many banks as they have, or click "Continue" when done
 *
 * Props:
 *   expenseItems   — all monthly + annual expense items, for fuzzy matching
 *   pendingBanks   — array of { name, colMap, transactions } already staged
 *   onAddBank      — (bankDraft) => void — appends a staged bank
 *   onRemoveBank   — (index) => void
 */
export default function WizardCsvStep({ expenseItems, pendingBanks, onAddBank, onRemoveBank }) {
  const fileRef = useRef(null)

  const [stage, setStage] = useState('name') // 'name' | 'upload' | 'map'
  const [bankName, setBankName] = useState('')
  const [csvFile, setCsvFile] = useState(null)
  const [statement, setStatement] = useState(null) // { headers, rows }
  const [colMap, setColMap] = useState(null)
  const [error, setError] = useState('')

  function resetForm() {
    setStage('name'); setBankName(''); setCsvFile(null)
    setStatement(null); setColMap(null)
    setError('')
  }

  function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = '' // so choosing the same file again still counts
    const reader = new FileReader()
    reader.onload = ev => {
      const read = readStatement(ev.target.result)
      if (!read.rows.length) { setError('That file has no transactions in it.'); return }
      setCsvFile(file)
      setStatement(read)
      setColMap(read.colMap)
      setStage('map')
      setError('')
    }
    reader.readAsText(file)
  }

  function handleAddThisBank() {
    const problem = mappingProblem(colMap)
    if (problem) { setError(problem); return }
    const raw = extractTransactions(statement.rows, colMap, null) // bank_account_id filled in after save
    if (!raw.length) {
      setError('No valid transactions found. Check your column mapping.')
      return
    }
    onAddBank({
      name: bankName.trim() || 'Unnamed Account',
      colMap,
      fileName: csvFile?.name ?? '',
      transactions: raw,
    })
    resetForm()
  }

  return (
    <div>
      {/* ── Staged banks list ── */}
      {pendingBanks.length > 0 && (
        <div className="wiz-bank-list">
          {pendingBanks.map((b, i) => (
            <div key={i} className="wiz-bank-chip">
              <span className="wiz-bank-chip-icon">🏦</span>
              <div className="wiz-bank-chip-info">
                <span className="wiz-bank-chip-name">{b.name}</span>
                <span className="wiz-bank-chip-sub">
                  {b.transactions.length} transactions
                  {b.fileName ? ` · ${b.fileName}` : ''}
                </span>
              </div>
              <button className="del-btn" onClick={() => onRemoveBank(i)} title="Remove">×</button>
            </div>
          ))}
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      {/* ── Stage: name the bank ── */}
      {stage === 'name' && (
        <div className="wiz-bank-add fadein">
          <div className="fg" style={{ marginBottom: '.85rem' }}>
            <label>Bank or card name</label>
            <input
              value={bankName}
              onChange={e => setBankName(e.target.value)}
              placeholder="e.g. Chase Checking, Wells Fargo Visa"
              autoFocus
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              className="btn btn-p"
              disabled={!bankName.trim()}
              onClick={() => { setStage('upload') }}
            >
              Continue →
            </button>
          </div>
        </div>
      )}

      {/* ── Stage: upload CSV for this bank ── */}
      {stage === 'upload' && (
        <div className="fadein">
          <div className="wiz-csv-zone" onClick={() => fileRef.current?.click()}>
            <div className="wiz-csv-zone-icon">📂</div>
            <div className="wiz-csv-zone-lbl">Upload CSV for {bankName}</div>
            <div className="wiz-csv-zone-hint">Exported from your bank's website or app</div>
            <input ref={fileRef} type="file" accept=".csv" onChange={handleFile} style={{ display: 'none' }} />
          </div>
          <div className="btn-row" style={{ justifyContent: 'space-between' }}>
            <button className="btn btn-g" onClick={() => setStage('name')}>← Back</button>
          </div>
        </div>
      )}

      {/* ── Stage: map columns ── */}
      {stage === 'map' && (
        <div className="fadein">
          <p className="rec-map-hint">
            Found <strong>{statement.rows.length}</strong> rows in <strong>{csvFile?.name}</strong>.
            Check that we read them correctly.
          </p>
          <ColumnMapper headers={statement.headers} rows={statement.rows} colMap={colMap} onChange={setColMap} />
          <div className="btn-row" style={{ justifyContent: 'space-between' }}>
            <button className="btn btn-g" onClick={() => setStage('upload')}>← Back</button>
            <button className="btn btn-p" onClick={handleAddThisBank}>Add this bank →</button>
          </div>
        </div>
      )}

      {/* Add another bank prompt, shown after at least one is staged and form is idle */}
      {pendingBanks.length > 0 && stage === 'name' && !bankName && (
        <p className="wiz-add-another-hint">Add another bank above, or continue to the next step when you're done.</p>
      )}
    </div>
  )
}
