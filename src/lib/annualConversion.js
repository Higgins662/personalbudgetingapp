import { supabase } from './supabase'

/**
 * Track a transaction's payee as its own yearly item. Runs in the database
 * as one step (promote_to_annual), so it can't stop halfway: the charge
 * leaves its own month, joins the yearly item, and is budgeted at what it
 * cost.
 *
 * @returns {string|null} the yearly expense_item id, or null on failure
 */
export async function promoteToAnnual(tx) {
  const { data, error } = await supabase.rpc('promote_to_annual', {
    p_user_id: tx.user_id,
    p_tx_id:   tx.id,
  })
  if (error) console.warn('promote_to_annual:', error.message)
  return error ? null : data
}

/**
 * Demote an annual expense_item back to monthly via the atomic RPC.
 * All its transactions merge back into the category's monthly numbers,
 * the item disappears from the Yearly tab, payee rules are repointed.
 *
 * @returns {{ error }} supabase-style result
 */
export async function demoteAnnualItem(userId, annualItemId) {
  const { error } = await supabase.rpc('demote_annual_item', {
    p_user_id: userId,
    p_item_id: annualItemId,
  })
  return { error }
}
