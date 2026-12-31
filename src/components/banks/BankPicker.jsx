import { useMemo, useState } from 'react'
import { BANKS, KINDS, POPULAR, banksOfKind, searchBanks } from '../../lib/banks'
import BankBadge from './BankBadge'
import './banks.css'

/**
 * Find a bank or card: the common ones up front, type to find the rest.
 *
 * onPick({ bank, name }) — `bank` is null for one that isn't on the list, and
 * `name` is what to call the account to begin with.
 */
export default function BankPicker({ onPick, autoFocus = false }) {
  const [query,   setQuery]   = useState('')
  const [showAll, setShowAll] = useState(false)
  const typed   = query.trim()
  const results = useMemo(() => searchBanks(typed), [typed])

  const pick = bank => onPick({ bank, name: bank.as })
  const pickUnlisted = () => onPick({ bank: null, name: typed })

  function handleKey(e) {
    if (e.key !== 'Enter' || !typed) return
    e.preventDefault()
    results.length ? pick(results[0]) : pickUnlisted()
  }

  return (
    <div className="bank-picker">
      <input
        className="bank-search" type="search" value={query} autoFocus={autoFocus}
        onChange={e => setQuery(e.target.value)} onKeyDown={handleKey}
        placeholder={`Search ${BANKS.length} banks and cards`} aria-label="Search for your bank or card"
        autoComplete="off" spellCheck={false}
      />

      {typed ? (
        <div className="bank-results">
          {results.map(b => <BankRow key={b.id} bank={b} onPick={pick} />)}
          <button type="button" className="bank-row bank-row-other" onClick={pickUnlisted}>
            <span className="bank-badge bank-badge-md bank-badge-add" aria-hidden="true">+</span>
            <span className="bank-row-text">
              <span className="bank-row-name">Add “{typed}”</span>
              <span className="bank-row-sub">{results.length ? 'If yours isn’t shown' : 'Not on our list, but its CSV will still work'}</span>
            </span>
          </button>
        </div>
      ) : (
        <>
          <div className="bank-grid">
            {POPULAR.map(b => (
              <button type="button" key={b.id} className="bank-tile" onClick={() => pick(b)}>
                <BankBadge name={b.name} size="lg" />
                <span className="bank-tile-name">{b.name}</span>
              </button>
            ))}
          </div>
          <button type="button" className="bank-link bank-all-toggle" aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>
            {showAll ? 'Hide the full list' : `See all ${BANKS.length}`}
          </button>
          {showAll && (
            <div className="bank-results bank-results-all fadein">
              {KINDS.map(k => (
                <section key={k.id}>
                  <h4 className="bank-kind">{k.label}</h4>
                  {banksOfKind(k.id).map(b => <BankRow key={b.id} bank={b} onPick={pick} />)}
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function BankRow({ bank, onPick }) {
  return (
    <button type="button" className="bank-row" onClick={() => onPick(bank)}>
      <BankBadge name={bank.name} />
      <span className="bank-row-text">
        <span className="bank-row-name">{bank.name}</span>
        <span className="bank-row-sub">{bank.domain}</span>
      </span>
    </button>
  )
}
