import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { fetchAll } from '../lib/fetchAll'
import { withoutDuplicates } from '../lib/csvParser'

export function useTransactions() {
  const { user } = useAuth()

  const [bankAccounts,  setBankAccounts]  = useState([])
  const [transactions,  setTransactions]  = useState([])
  const [loading,       setLoading]       = useState(true)
  const [error,         setError]         = useState(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    const [baRes, txRes] = await Promise.all([
      supabase.from('bank_accounts').select('*').eq('user_id', user.id).order('created_at'),
      fetchAll(() => supabase.from('transactions').select('*').eq('user_id', user.id)
        .order('date', { ascending: false }).order('id')),
    ])
    const err = baRes.error || txRes.error
    if (err) { setError(err.message); setLoading(false); return }
    setBankAccounts(baRes.data ?? [])
    setTransactions(txRes.data ?? [])
    setLoading(false)
  }, [user])

  useEffect(() => { load() }, [load])

  // ── Bank accounts ──────────────────────────────────────────────────────────
  async function addBankAccount(row) {
    const { data, error } = await supabase
      .from('bank_accounts')
      .insert({ ...row, user_id: user.id })
      .select().single()
    if (!error) setBankAccounts(prev => [...prev, data])
    return { data, error }
  }

  async function updateBankAccount(id, fields) {
    setBankAccounts(prev => prev.map(b => b.id === id ? { ...b, ...fields } : b))
    const { error } = await supabase.from('bank_accounts').update(fields).eq('id', id)
    if (error) load()
    return { error }
  }

  async function deleteBankAccount(id) {
    setBankAccounts(prev => prev.filter(b => b.id !== id))
    // Cascade deletes transactions via DB FK or delete manually
    await supabase.from('transactions').delete().eq('bank_account_id', id)
    await supabase.from('bank_accounts').delete().eq('id', id)
  }

  // ── Transactions ───────────────────────────────────────────────────────────
  /**
   * Insert new transactions, leaving out any already saved (see
   * withoutDuplicates). Exports usually overlap, so this is the normal case.
   * Returns { data, error, duplicatesSkipped }.
   */
  async function insertTransactions(rows) {
    if (!rows.length) return { data: [], error: null, duplicatesSkipped: 0 }

    // Only look at the same accounts and dates — cheap even with years saved.
    const bankIds = [...new Set(rows.map(r => r.bank_account_id))]
    const dates   = rows.map(r => r.date).sort()
    const { data: saved, error: lookupError } = await fetchAll(() => supabase
      .from('transactions')
      .select('id, bank_account_id, date, amount, description')
      .eq('user_id', user.id)
      .in('bank_account_id', bankIds)
      .gte('date', dates[0])
      .lte('date', dates.at(-1))
      .order('id'))
    // Without this list every row would look new, so stop rather than guess.
    if (lookupError) return { data: null, error: lookupError, duplicatesSkipped: 0 }

    const { fresh, skipped: duplicatesSkipped } = withoutDuplicates(rows, saved)
    const tagged = fresh.map(r => ({ ...r, user_id: user.id }))
    const BATCH_SIZE = 500
    const allData = []
    for (let i = 0; i < tagged.length; i += BATCH_SIZE) {
      const batch = tagged.slice(i, i + BATCH_SIZE)
      const { data, error } = await supabase
        .from('transactions')
        .insert(batch)
        .select()
      if (error) return { data: null, error, duplicatesSkipped }
      allData.push(...(data ?? []))
    }
    setTransactions(prev => [...allData, ...prev])
    return { data: allData, error: null, duplicatesSkipped }
  }

  async function updateTransaction(id, fields) {
    setTransactions(prev => prev.map(t => t.id === id ? { ...t, ...fields } : t))
    const { error } = await supabase.from('transactions').update(fields).eq('id', id)
    if (error) load()
    return { error }
  }

  async function deleteTransaction(id) {
    setTransactions(prev => prev.filter(t => t.id !== id))
    await supabase.from('transactions').delete().eq('id', id)
  }

  return {
    bankAccounts, transactions,
    loading, error, reload: load,
    addBankAccount, updateBankAccount, deleteBankAccount,
    insertTransactions, updateTransaction, deleteTransaction,
  }
}
