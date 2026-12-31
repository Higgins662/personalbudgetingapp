import { readStatement } from './csvParser'

/** What the file picker offers. Phones and Excel label CSVs in different ways. */
export const STATEMENT_TYPES = '.csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel'

/**
 * Read a downloaded statement in the browser. Returns { statement } or
 * { error }, with a message that says what to do instead.
 */
export async function openStatement(file) {
  const text = await file.text()
  if (text.startsWith('%PDF')) {
    return { error: 'That’s a PDF. Veravo needs the CSV file, so go back to your bank’s download screen and choose CSV or Spreadsheet.' }
  }
  // Excel workbooks are zip files; the older kind starts with these bytes.
  if (text.startsWith('PK') || text.startsWith('\uFFFD\uFFFD\u0011')) {
    return { error: 'That’s an Excel workbook. Choose CSV at your bank instead, or open the file and save it as CSV.' }
  }
  const statement = readStatement(text)
  if (!statement.rows.length) return { error: 'That file has no transactions in it.' }
  return { statement }
}
