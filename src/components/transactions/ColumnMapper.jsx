import { useId, useMemo } from 'react'
import { extractTransactions, mappingProblem, summarize } from '../../lib/csvParser'
import { fmt } from '../../lib/format'
import '../../pages/ReconcilePage.css'

/**
 * Confirm what each column in a statement means. Used by setup and by the
 * monthly import. Usually the guess is right and there is nothing to change;
 * the totals line is there so a wrong guess is obvious before importing.
 */
export default function ColumnMapper({ headers, rows, colMap, onChange }) {
  const id = useId()
  const split = colMap.amountSign === 'split'
  const set = fields => onChange({ ...colMap, ...fields })

  const read = useMemo(
    () => (mappingProblem(colMap) ? null : extractTransactions(rows, colMap, null)),
    [rows, colMap])
  const totals = read && summarize(read)
  const unreadable = read ? rows.length - read.length : 0

  const column = (key, label) => (
    <div className="fg" key={key}>
      <label htmlFor={id + key}>{label}</label>
      <select id={id + key} value={colMap[key]} onChange={e => set({ [key]: e.target.value })}>
        <option value="">— Select —</option>
        {headers.map(h => <option key={h} value={h}>{h}</option>)}
      </select>
    </div>
  )

  return (
    <>
      <div className="fgrid">
        {column('dateCol', 'Date column')}
        {column('descCol', 'Description column')}
        <div className="fg">
          <label htmlFor={`${id}count`}>Amounts are in…</label>
          <select
            id={`${id}count`}
            value={split ? '2' : '1'}
            onChange={e => set(e.target.value === '2'
              ? { amountSign: 'split', amountCol: '', creditCol: '' }
              : { amountSign: 'negative', creditCol: '' })}
          >
            <option value="1">One column</option>
            <option value="2">Two columns: money out and money in</option>
          </select>
        </div>
        {split
          ? [column('amountCol', 'Money out (debits)'), column('creditCol', 'Money in (credits)')]
          : column('amountCol', 'Amount column')}
      </div>

      {totals && (
        <div className="rec-read-check" role="status">
          <div>
            We read this as{' '}
            <strong className="v-red">{fmt(totals.out.total)} spent</strong> ({totals.out.count}) and{' '}
            <strong className="v-green">{fmt(totals.in.total)} received</strong> ({totals.in.count}).
            {unreadable > 0 && ` ${unreadable} row${unreadable === 1 ? '' : 's'} without a date or amount left out.`}
          </div>
          {!split && (
            <button type="button" className="btn btn-g"
              onClick={() => set({ amountSign: colMap.amountSign === 'positive' ? 'negative' : 'positive' })}>
              ⇄ That's backwards
            </button>
          )}
        </div>
      )}

      <div className="rec-sample">
        <div className="rec-sample-label">First 3 rows of your file</div>
        <div className="rec-sample-scroll">
          <table>
            <thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.slice(0, 3).map((row, i) => (
                <tr key={i}>{headers.map(h => <td key={h}>{row[h]}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
