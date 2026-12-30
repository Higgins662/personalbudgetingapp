import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import {
  startOfMonth, startOfYear, addMonths, addYears, yearOfMonth,
  previousAvailable, nextAvailable, landingMonth,
} from '../lib/periods'

export function formatMonthLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}
export function formatYearLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00')
  return d.getFullYear().toString()
}

/**
 * Manages monthly and yearly budget periods.
 *
 * On mount: ensures the current month's and current year's periods exist
 * (auto-rolling forward from the most recent prior period if needed),
 * then loads them plus their period_items.
 *
 * Exposes a `viewingMonth`/`viewingYear` selector so the UI can browse
 * the current or previous period without changing what's "active."
 */
export function usePeriods() {
  const { user } = useAuth()

  const [currentMonthPeriod, setCurrentMonthPeriod] = useState(null) // { id, period_start }
  const [currentYearPeriod,  setCurrentYearPeriod]  = useState(null)
  const [monthItems, setMonthItems] = useState([]) // period_items for the viewed month
  const [yearItems,  setYearItems]  = useState([]) // period_items for the year on the Yearly tab
  const [monthYearItems, setMonthYearItems] = useState([]) // ...and for the year the viewed month falls in

  const [prevMonthItems, setPrevMonthItems] = useState([]) // the periods before those, for overspend warnings
  const [prevYearItems,  setPrevYearItems]  = useState([])

  const [viewingMonth, setViewingMonth] = useState(startOfMonth())
  const [viewingYear,  setViewingYear]  = useState(startOfYear())

  const [availableMonths, setAvailableMonths] = useState([]) // [period_start, ...] descending
  const [availableYears,  setAvailableYears]  = useState([])

  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const [rolling, setRolling] = useState(false)

  // ── Ensure current periods exist, then load everything ─────────────────────
  const init = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)

    const thisMonth = startOfMonth()
    const thisYear  = startOfYear()

    const [monthRes, yearRes] = await Promise.all([
      supabase.rpc('get_or_create_period', { p_user_id: user.id, p_period_type: 'monthly', p_period_start: thisMonth }),
      supabase.rpc('get_or_create_period', { p_user_id: user.id, p_period_type: 'yearly',  p_period_start: thisYear }),
    ])

    // Log errors from period creation but don't block — periods may already exist
    if (monthRes.error) console.warn('get_or_create_period (monthly):', monthRes.error.message)
    if (yearRes.error)  console.warn('get_or_create_period (yearly):', yearRes.error.message)

    const { data: allPeriods } = await supabase
      .from('budget_periods')
      .select('id, period_type, period_start')
      .eq('user_id', user.id)
      .order('period_start', { ascending: false })

    const months = (allPeriods ?? []).filter(p => p.period_type === 'monthly')
    const years  = (allPeriods ?? []).filter(p => p.period_type === 'yearly')

    setAvailableMonths(months.map(p => p.period_start))
    setAvailableYears(years.map(p => p.period_start))

    // "Current" = the LATEST period. After an early rollover the newly-created
    // future month becomes the working month, not a "past" one.
    const curMonth = months[0] ?? null
    const curYear  = years[0]  ?? null
    setCurrentMonthPeriod(curMonth)
    setCurrentYearPeriod(curYear)

    // Land on the current month if anything has been applied to it, otherwise
    // on the most recent month with activity: a brand new, all-zero month
    // isn't a useful thing to open to. The user can still step forward.
    const recent = months.slice(0, 12)
    const startById = Object.fromEntries(recent.map(p => [p.id, p.period_start]))
    const { data: activeItems } = recent.length
      ? await supabase.from('period_items').select('period_id')
          .in('period_id', recent.map(p => p.id)).neq('actual', 0)
      : { data: [] }
    const withActivity = new Set((activeItems ?? []).map(pi => startById[pi.period_id]))
    setViewingMonth(landingMonth(recent.map(p => p.period_start), withActivity, thisMonth))
    setViewingYear(curYear?.period_start ?? thisYear)

    setLoading(false)
  }, [user])

  useEffect(() => { init() }, [init])

  // ── Load period_items whenever the viewed month/year changes ───────────────
  const fetchItems = useCallback(async (periodType, periodStart) => {
    if (!user) return []
    const { data: period } = await supabase
      .from('budget_periods')
      .select('id')
      .eq('user_id', user.id).eq('period_type', periodType).eq('period_start', periodStart)
      .maybeSingle()
    if (!period) return []
    const { data } = await supabase.from('period_items').select('*').eq('period_id', period.id)
    return data ?? []
  }, [user])

  const loadMonthItems = useCallback(async (monthStart) => {
    setMonthItems(await fetchItems('monthly', monthStart))
  }, [fetchItems])

  const loadYearItems = useCallback(async (yearStart) => {
    setYearItems(await fetchItems('yearly', yearStart))
  }, [fetchItems])

  const monthsYear = yearOfMonth(viewingMonth)
  const loadMonthYearItems = useCallback(async (yearStart) => {
    setMonthYearItems(await fetchItems('yearly', yearStart))
  }, [fetchItems])

  useEffect(() => { if (!loading) loadMonthItems(viewingMonth) }, [viewingMonth, loading, loadMonthItems])
  useEffect(() => { if (!loading) loadYearItems(viewingYear) },   [viewingYear,  loading, loadYearItems])
  useEffect(() => { if (!loading) loadMonthYearItems(monthsYear) }, [monthsYear, loading, loadMonthYearItems])

  // Neighbouring periods that exist — see previousAvailable() for why this
  // isn't simply "one month either side".
  const prevMonth = previousAvailable(availableMonths, viewingMonth)
  const nextMonth = nextAvailable(availableMonths, viewingMonth)
  const prevYear  = previousAvailable(availableYears, viewingYear)
  const nextYear  = nextAvailable(availableYears, viewingYear)

  useEffect(() => {
    if (loading) return
    let alive = true
    const load = async (type, start, set) => {
      const items = start ? await fetchItems(type, start) : []
      if (alive) set(items)
    }
    load('monthly', prevMonth, setPrevMonthItems)
    load('yearly',  prevYear,  setPrevYearItems)
    return () => { alive = false }
  }, [loading, prevMonth, prevYear, fetchItems])

  // ── Manual rollover ──────────────────────────────────────────────────────
  async function startNewMonth() {
    if (!currentMonthPeriod) return
    setRolling(true)
    const nextStart = addMonths(currentMonthPeriod.period_start, 1)
    const { data: newId, error } = await supabase.rpc('get_or_create_period', {
      p_user_id: user.id, p_period_type: 'monthly', p_period_start: nextStart,
    })
    setRolling(false)
    if (error) return { error }
    await init() // refresh available periods + current pointers
    setViewingMonth(nextStart)
    return { error: null, periodId: newId }
  }

  async function startNewYear() {
    if (!currentYearPeriod) return
    setRolling(true)
    const nextStart = addYears(currentYearPeriod.period_start, 1)
    const { data: newId, error } = await supabase.rpc('get_or_create_period', {
      p_user_id: user.id, p_period_type: 'yearly', p_period_start: nextStart,
    })
    setRolling(false)
    if (error) return { error }
    await init()
    setViewingYear(nextStart)
    return { error: null, periodId: newId }
  }

  // ── Item-level update/insert within the viewed period ───────────────────────
  async function updatePeriodItem(periodItemId, field, value) {
    setMonthItems(prev => prev.map(pi => pi.id === periodItemId ? { ...pi, [field]: value } : pi))
    setYearItems (prev => prev.map(pi => pi.id === periodItemId ? { ...pi, [field]: value } : pi))
    setMonthYearItems(prev => prev.map(pi => pi.id === periodItemId ? { ...pi, [field]: value } : pi))
    const { error } = await supabase.from('period_items').update({ [field]: value }).eq('id', periodItemId)
    if (error) { loadMonthItems(viewingMonth); loadYearItems(viewingYear); loadMonthYearItems(monthsYear) }
    return { error }
  }

  /** Ensure a period_items row exists for a newly-created income/expense item */
  async function ensurePeriodItem(itemId, itemType, frequency = 'monthly') {
    await supabase.rpc('ensure_period_item', {
      p_user_id: user.id, p_item_id: itemId, p_item_type: itemType, p_frequency: frequency,
    })
    // Refresh whichever list is relevant
    if (frequency === 'annual') { loadYearItems(viewingYear); loadMonthYearItems(monthsYear) }
    else loadMonthItems(viewingMonth)
  }

  const isViewingCurrentMonth = viewingMonth === currentMonthPeriod?.period_start
  const isViewingCurrentYear  = viewingYear  === currentYearPeriod?.period_start

  // The last month before "current" — most likely where the real, most recent
  // activity lives. Distinct from genuinely old months two or more back,
  // where "view only" framing still applies.
  const isViewingMostRecentPastMonth = !isViewingCurrentMonth
    && !!currentMonthPeriod
    && nextMonth === currentMonthPeriod.period_start

  return {
    loading, error, rolling,
    availableMonths, availableYears,
    currentMonthPeriod, currentYearPeriod,
    viewingMonth, viewingYear,
    setViewingMonth, setViewingYear,
    isViewingCurrentMonth, isViewingCurrentYear, isViewingMostRecentPastMonth,
    canGoPrevMonth: !!prevMonth, canGoNextMonth: !!nextMonth,
    canGoPrevYear:  !!prevYear,  canGoNextYear:  !!nextYear,
    goPrevMonth: () => prevMonth && setViewingMonth(prevMonth),
    goNextMonth: () => nextMonth && setViewingMonth(nextMonth),
    goPrevYear:  () => prevYear  && setViewingYear(prevYear),
    goNextYear:  () => nextYear  && setViewingYear(nextYear),
    monthItems, yearItems, monthYearItems, prevMonthItems, prevYearItems,
    updatePeriodItem, ensurePeriodItem,
    startNewMonth, startNewYear,
    reload: init,
  }
}
