/** Supabase's limit on rows per request (project settings → API → max rows). */
const PAGE = 1000

/**
 * Read every row of a query. Past the limit the API just stops, without
 * saying so, and 1,000 rows is about a year of one busy card.
 *
 * @param {() => object} query — builds the query afresh for each page. Order
 *   it by something unique, or rows can repeat or go missing between pages.
 * @returns {{ data: Object[] | null, error: Object | null }}
 */
export async function fetchAll(query) {
  const rows = []
  for (;;) {
    const { data, error } = await query().range(rows.length, rows.length + PAGE - 1)
    if (error) return { data: null, error }
    rows.push(...data)
    if (data.length < PAGE) return { data: rows, error: null }
  }
}
