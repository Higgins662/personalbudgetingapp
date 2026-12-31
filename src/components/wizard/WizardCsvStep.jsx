import { useState } from 'react'
import { extractTransactions, mappingProblem } from '../../lib/csvParser'
import { bankForAccount } from '../../lib/banks'
import { downloadDates } from '../../lib/downloadDates'
import { localDate } from '../../lib/periods'
import ColumnMapper from '../transactions/ColumnMapper'
import BankBadge from '../banks/BankBadge'
import BankPicker from '../banks/BankPicker'
import DownloadGuide from '../banks/DownloadGuide'

/**
 * The setup wizard's statements step: one or more bank statement CSVs.
 *
 * Unlike a single-file upload, this lets the user:
 *   1. Pick a bank or card from the list
 *   2. Follow the steps to download its CSV, drop it in, check the columns
 *   3. See it added to a running list of "pending banks"
 *   4. Repeat for as many banks as they have, or click "Continue" when done
 *
 * Props:
 *   pendingBanks   — array of { name, colMap, transactions } already staged
 *   onAddBank      — (bankDraft) => void — appends a staged bank
 *   onRemoveBank   — (index) => void
 */
export default function WizardCsvStep({ pendingBanks, onAddBank, onRemoveBank }) {
  const [stage, setStage] = useState('pick') // 'pick' | 'download' | 'map'
  const [bank, setBank] = useState(null) // from the bank list, or null if it isn't on it
  const [bankName, setBankName] = useState('')
  const [csvFile, setCsvFile] = useState(null)
  const [statement, setStatement] = useState(null) // { headers, rows }
  const [colMap, setColMap] = useState(null)
  const [error, setError] = useState('')

  function resetForm() {
    setStage('pick'); setBank(null); setBankName(''); setCsvFile(null)
    setStatement(null); setColMap(null)
    setError('')
  }

  function handlePick({ bank, name }) {
    setBank(bank); setBankName(name); setError(''); setStage('download')
  }

  function handleStatement(read, file) {
    const name = bankName.trim()
    if (!name) return 'Give this account a name first, then add the file again.'
    if (pendingBanks.some(b => b.name.toLowerCase() === name.toLowerCase())) {
      return `You’ve already added ${name}. Give this one a different name so you can tell them apart, then add the file again.`
    }
    setCsvFile(file)
    setStatement(read)
    setColMap(read.colMap)
    setStage('map')
    setError('')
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
              <BankBadge name={bankForAccount(b.name)?.name ?? b.name} />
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

      {/* ── Stage: pick the bank ── */}
      {stage === 'pick' && (
        <div className="fadein" style={{ marginBottom: '1rem' }}>
          <BankPicker onPick={handlePick} />
        </div>
      )}

      {/* ── Stage: download its CSV. Stays mounted on the next one so its
             floating window can say to come back. ── */}
      {(stage === 'download' || stage === 'map') && (
        <div className={stage === 'download' ? 'fadein' : undefined}>
          <DownloadGuide
            bank={bank}
            name={bankName.trim() || 'New account'}
            dates={downloadDates([], null, localDate())}
            received={stage === 'map'}
            onStatement={handleStatement}
            onChangeBank={() => setStage('pick')}
          >
            <div className="fg">
              <label htmlFor="setup-account-name">What to call it</label>
              <input id="setup-account-name" value={bankName} onChange={e => setBankName(e.target.value)} placeholder="e.g. Chase Checking" />
            </div>
          </DownloadGuide>
          {stage === 'download' && (
            <div className="btn-row" style={{ marginTop: '1rem' }}>
              <button className="btn btn-g" onClick={() => setStage('pick')}>← Back</button>
            </div>
          )}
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
            <button className="btn btn-g" onClick={() => setStage('download')}>← Back</button>
            <button className="btn btn-p" onClick={handleAddThisBank}>Add this bank →</button>
          </div>
        </div>
      )}

      {/* Add another bank prompt, shown after at least one is staged and form is idle */}
      {pendingBanks.length > 0 && stage === 'pick' && (
        <p className="wiz-add-another-hint">Add another bank or card above, or continue to the next step when you're done.</p>
      )}
    </div>
  )
}
