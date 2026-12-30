import { supabase } from './supabase'
import { DEFAULT_GOALS } from './goalSeedData'

/** Save a first budget from buildPlan(). All of it is saved, or none. */
export async function createBudget(userId, plan) {
  const { error } = await supabase.rpc('create_budget', { p_user_id: userId, p_plan: plan })
  return { error }
}

/** Insert the 5 sample savings goals. */
export async function seedSampleGoals(userId) {
  const { error } = await supabase
    .from('savings_goals')
    .insert(DEFAULT_GOALS.map(g => ({ ...g, user_id: userId })))
  return { error }
}

/**
 * Has this user finished setup? Throws if we can't tell: "no" sends them to
 * the setup wizard, which is the wrong place for someone whose connection
 * dropped for a second.
 */
export async function userHasBudget(userId) {
  for (const table of ['income_items', 'expense_items']) {
    const { data, error } = await supabase.from(table).select('id').eq('user_id', userId).limit(1)
    if (error) throw new Error(error.message)
    if (data.length) return true
  }
  return false
}
