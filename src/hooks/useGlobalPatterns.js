import { useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { shareableMerchant } from '../lib/merchantKey'

/**
 * Crowd-sourced category suggestions ("Others categorize this as ...").
 *
 * Only a merchant's name ever leaves the browser, never the full bank
 * description, and nothing at all for payments between people. The database
 * keeps one vote per user per merchant and only answers for merchants that
 * at least two different users agree on. See lib/merchantKey.js.
 */
export function useGlobalPatterns() {
  /**
   * Look up suggestions for a batch of transaction descriptions.
   * Resolves to a Map of description -> { category_name, likely_annual,
   * contributors }. Suggestions are a convenience, so any failure resolves
   * to an empty Map rather than blocking the import that asked.
   */
  const suggest = useCallback(async (descriptions) => {
    const merchantOf = new Map((descriptions ?? []).map(d => [d, shareableMerchant(d)]))
    const merchants  = [...new Set(merchantOf.values())].filter(Boolean)
    if (!merchants.length) return new Map()

    const { data, error } = await supabase.rpc('suggest_categories', { p_descriptions: merchants })
    if (error) return new Map()
    const answers = new Map((data ?? []).map(row => [row.description, row]))
    return new Map([...merchantOf].filter(([, m]) => answers.has(m)).map(([d, m]) => [d, answers.get(m)]))
  }, [])

  /**
   * Record that this user filed a description under a category. Fire-and-
   * forget: a failure here must never block the user's own action. The
   * server skips anyone who has opted out in Settings, and rejects
   * categories the user doesn't have.
   */
  const contribute = useCallback(async (description, categoryName, likelyAnnual = false) => {
    const merchant = shareableMerchant(description)
    if (!merchant || !categoryName) return { error: null }

    const { error } = await supabase.rpc('contribute_payee_pattern', {
      p_pattern:       merchant,
      p_category_name: categoryName,
      p_likely_annual: likelyAnnual,
    })
    return { error }
  }, [])

  return { suggest, contribute }
}
