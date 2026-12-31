import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { STEPS_CHECKED, stepsFor } from '../../lib/banks'
import { dateSpan } from '../../lib/downloadDates'
import { STATEMENT_TYPES, openStatement } from '../../lib/statementFile'
import { canFloat, useFloatingWindow } from './useFloatingWindow'
import BankBadge from './BankBadge'
import './banks.css'

/**
 * Walks someone through getting a CSV from their bank: which dates, a link to
 * the bank's own site, what to click there, and somewhere to put the file.
 *
 * Veravo can't see or add anything to the bank's page. Instead the steps can
 * float in a small window on top of it, where the browser allows that. The
 * two take separate clicks on purpose: browsers let one click open one
 * window, and block the bank's tab if we try for both.
 *
 * Props:
 *   bank        — entry from lib/banks, or null if it isn't on the list
 *   name        — what the account is called
 *   dates       — from downloadDates()
 *   received    — true once a file is in. The page part disappears, and the
 *                 floating window says to come back.
 *   onStatement — ({ headers, rows, … }, file) => a message if there's a
 *                 problem, shown beside the drop area; otherwise nothing
 *   onChangeBank
 *   children    — anything to show between the heading and the steps
 */
export default function DownloadGuide({ bank, name, dates, received = false, onStatement, onChangeBank, children }) {
  const [error, setError] = useState('')
  const float = useFloatingWindow()
  const { container, close } = float

  // Once the file is in and they're back on this tab, the window has done its job.
  useEffect(() => {
    if (!received || !container) return
    const done = () => { if (document.visibilityState === 'visible' && document.hasFocus()) close() }
    done()
    window.addEventListener('focus', done)
    document.addEventListener('visibilitychange', done)
    return () => {
      window.removeEventListener('focus', done)
      document.removeEventListener('visibilitychange', done)
    }
  }, [received, container, close])

  async function handleFile(file) {
    setError('')
    const { statement, error } = await openStatement(file)
    setError(error ?? onStatement(statement, file) ?? '')
  }

  const steps = <Steps bank={bank} dates={dates} />
  const drop  = <DropZone onFile={handleFile} />
  const problem = error && <div className="alert alert-error" role="alert">{error}</div>

  return (
    <>
      {!received && (
        <div className="bank-guide">
          <div className="bank-guide-hdr">
            <BankBadge name={bank?.name ?? name} size="lg" />
            <div className="bank-row-text">
              <span className="bank-guide-name">{name}</span>
              <span className="bank-row-sub">
                {bank ? bank.domain : 'Not on our list'}
                {onChangeBank && <> · <button type="button" className="bank-link" onClick={onChangeBank}>{bank ? 'Not your bank?' : 'Find your bank'}</button></>}
              </span>
            </div>
          </div>

          {children}

          <div className="bank-dates">
            <span className="bank-dates-label">Dates to download</span>
            <strong>{dateSpan(dates)}</strong>
            <span className="bank-row-sub">
              {dates.last
                ? 'This starts a week before your last saved transaction, to catch late ones. Repeats are skipped.'
                : 'A few months gives you a better picture than one.'}
            </span>
          </div>

          <div className="bank-open">
            <OpenBank bank={bank} />
            {canFloat() && (container
              ? <button type="button" className="btn btn-g" onClick={close}>Close the small window</button>
              : <button type="button" className="btn btn-g" onClick={float.open}>Keep these steps on top</button>)}
          </div>
          <p className="bank-row-sub">
            You sign in on your bank’s own site. Veravo never sees your password.
          </p>
          {!bank?.phone && (
            <p className="bank-phone-note">On a phone? Most banks only offer this download on their full website, so a computer is easier.</p>
          )}

          {steps}
          {problem}
          {drop}
        </div>
      )}

      {container && createPortal(
        // Dropping a file beside the box would otherwise open it in this window.
        <div className="bank-float" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
          {received ? (
            <div className="bank-float-done">
              <strong>Got your file.</strong>
              <p>Go back to Veravo to check it.</p>
              <button type="button" className="btn btn-p" onClick={() => { window.focus(); close() }}>Back to Veravo</button>
            </div>
          ) : (
            <>
              <div className="bank-float-hdr">
                <strong>{name}</strong>
                <span>{dateSpan(dates)}</span>
              </div>
              <OpenBank bank={bank} />
              {steps}
              {problem}
              {drop}
            </>
          )}
        </div>,
        container,
      )}
    </>
  )
}

function OpenBank({ bank }) {
  if (!bank) return <p className="bank-open-none">Sign in on your bank’s website, in another tab.</p>
  return (
    <a className="btn btn-p" href={bank.url} target="_blank" rel="noopener noreferrer">
      Open {bank.domain} <span aria-hidden="true">↗</span>
    </a>
  )
}

function Steps({ bank, dates }) {
  if (bank?.noCsv) return <div className="alert alert-info bank-note">{bank.note}</div>
  return (
    <div className="bank-steps">
      {!bank?.steps && (
        <p className="bank-row-sub">We don’t have exact steps for {bank?.name ?? 'this one'} yet, so here’s what to look for once you’re signed in.</p>
      )}
      <ol>
        {stepsFor(bank, dateSpan(dates)).map((s, i) => <li key={i}><Labels text={s} /></li>)}
      </ol>
      {bank?.note && <p className="bank-note">{bank.note}</p>}
      {bank?.steps && <p className="bank-row-sub">Steps checked {STEPS_CHECKED}. Banks change their pages, so the wording may differ a little.</p>}
    </div>
  )
}

/** "click **Download**" → the label in bold. */
const Labels = ({ text }) => text.split('**').map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part)

function DropZone({ onFile }) {
  const [over, setOver] = useState(false)
  return (
    <label
      className={`bank-drop${over ? ' over' : ''}`}
      onDragOver={e => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault(); setOver(false)
        const file = e.dataTransfer.files?.[0]
        if (file) onFile(file)
      }}
    >
      <span className="bank-drop-main">Add the CSV file</span>
      <span className="bank-row-sub">Drop it here, or click to choose it</span>
      <input
        type="file" accept={STATEMENT_TYPES}
        onChange={e => {
          const file = e.target.files?.[0]
          e.target.value = '' // so choosing the same file again still counts
          if (file) onFile(file)
        }}
      />
    </label>
  )
}
