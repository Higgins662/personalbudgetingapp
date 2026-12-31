import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { fetchAll } from '../lib/fetchAll'
import { localDate } from '../lib/periods'
import { detectCycle, suggestDueDay, usesDayOfMonth, patternKey, canonicalizeKeys, anchorDaysOf } from '../lib/cadence'

/**
 * Works out when paychecks land, and how much each one is, for the calendar.
 *
 * An income line is a bank's total for the month and has no date. Paydays
 * come from the deposits behind it, through the same cadence engine as
 * recurring bills: most pay is biweekly and lands on days 30, 16, 2, 18, 4,
 * so a day of the month would be meaningless.
 *
 * Amounts come from the transactions too, not from period_items: a month's
 * `actual` is the sum of every deposit, 2-3x a single paycheck.
 *
 * @returns {{
 *   incomeStreams: { [itemId]: Array<{ cycle, medianGap, dueDay, lastDate, anchorDays, avgAmount }> },
 *   loading: boolean,
 * }}
 */
export function useIncomeDueDates(months = 12) {
  const { user } = useAuth()
  const [incomeStreams, setIncomeStreams] = useState({})
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)

    const since = new Date()
    since.setMonth(since.getMonth() - months)
    const sinceStr = localDate(since)

    const { data } = await fetchAll(() => supabase
      .from('transactions')
      .select('matched_income_id, date, amount, description, ignored')
      .eq('user_id', user.id)
      .gte('date', sinceStr)
      .gt('amount', 0)
      .eq('ignored', false)
      .is('matched_expense_id', null) // a refund, not income
      .order('date', { ascending: false }).order('id'))

    const deposits = data ?? []

    // Income matching runs at import time against whatever income_items
    // existed then, so deposits that predate an item keep a null
    // matched_income_id — for this user, most paychecks. Cadence needs the
    // whole series to see the rhythm, so deposits are grouped by pattern
    // first and then attributed to whichever income item that pattern's
    // matched deposits point at.
    //
    // patternKey (not normalizePattern) because payroll descriptions carry a
    // week/batch number that differs every deposit; canonicalizeKeys then
    // merges the variants where the bank appends the account holder's name
    // to some deposits and not others. Without both, every paycheck is its
    // own single-occurrence group and no cadence is ever found.
    const rawKeyByTx = new Map()
    for (const tx of deposits) rawKeyByTx.set(tx, patternKey(tx.description))
    const canonical = canonicalizeKeys([...rawKeyByTx.values()])
    const keyOf = tx => canonical[rawKeyByTx.get(tx)] ?? rawKeyByTx.get(tx)

    const itemIdByKey = {}
    for (const tx of deposits) {
      if (!tx.matched_income_id) continue
      itemIdByKey[keyOf(tx)] = tx.matched_income_id
    }

    // One bank can take pay from several employers, each with its own rhythm.
    const byItemId = {}
    for (const tx of deposits) {
      const itemId = tx.matched_income_id ?? itemIdByKey[keyOf(tx)]
      if (!itemId) continue
      const payers = (byItemId[itemId] ??= {})
      ;(payers[keyOf(tx)] ??= []).push(tx)
    }

    const streams = {}
    for (const [itemId, payers] of Object.entries(byItemId)) {
      const found = Object.values(payers).map(toStream).filter(Boolean)
      // No payer has a rhythm alone (each deposit worded differently, say):
      // see whether the line as a whole does.
      streams[itemId] = found.length ? found : [toStream(Object.values(payers).flat())].filter(Boolean)
    }

    setIncomeStreams(streams)
    setLoading(false)
  }, [user, months])

  useEffect(() => { load() }, [load])

  return { incomeStreams, loading }
}

/** The rhythm of one set of deposits, or null if it has none. */
function toStream(txs) {
  // Already known to be income, so a single clean gap is believable here in
  // a way it isn't for spending.
  const cycleInfo = detectCycle(txs, { lenient: true })
  if (!cycleInfo) return null

  // One deposit per date: a paycheck split across two rows on the same day is
  // one payday, and its amount is their sum.
  const byDate = {}
  for (const t of txs) byDate[t.date] = (byDate[t.date] || 0) + Math.abs(t.amount)
  const amounts = Object.values(byDate)

  return {
    cycle:      cycleInfo.cycle,
    medianGap:  cycleInfo.medianGap,
    dueDay:     usesDayOfMonth(cycleInfo.cycle) ? suggestDueDay(txs) : null,
    lastDate:   Object.keys(byDate).sort().at(-1),
    anchorDays: cycleInfo.cycle === 'semimonthly' ? anchorDaysOf(txs) : null,
    avgAmount:  amounts.reduce((s, a) => s + a, 0) / amounts.length,
  }
}
